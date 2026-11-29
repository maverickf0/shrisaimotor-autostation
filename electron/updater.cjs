const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { URL } = require('url');

const PKG_PATH = path.join(__dirname, '..', 'package.json');

function getPackageInfo() {
  try {
    return JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  } catch (_) {
    return { version: '1.3.0', autoupdate: { githubRepo: '' } };
  }
}

function getCurrentVersion() {
  return String(getPackageInfo().version || '1.3.0').replace(/^v/i, '');
}

function getConfiguredRepo(overrideRepo = '') {
  const pkg = getPackageInfo();
  return String(overrideRepo || pkg.autoupdate?.githubRepo || '').trim();
}

function compareSemver(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function fetchJson(targetUrl, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    const u = new URL(targetUrl);
    const req = https.get(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        headers: {
          'User-Agent': 'Shrisaimotor-AutoStation-Updater',
          Accept: 'application/vnd.github+json'
        }
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
          return resolve(fetchJson(res.headers.location, maxRedirects - 1));
        }
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 400) {
            return reject(new Error(`GitHub check failed (HTTP ${res.statusCode}): ${raw.slice(0, 160)}`));
          }
          try {
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(new Error('Invalid response from GitHub Releases API'));
          }
        });
      }
    );
    req.setTimeout(8000, () => {
      req.destroy(new Error('Update check timed out (offline or GitHub unreachable)'));
    });
    req.on('error', reject);
  });
}

function downloadFileWithProgress(targetUrl, destPath, onProgress = null, maxRedirects = 6) {
  return new Promise((resolve, reject) => {
    const u = new URL(targetUrl);
    const req = https.get(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        headers: { 'User-Agent': 'Shrisaimotor-AutoStation-Updater' }
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
          res.resume();
          return resolve(downloadFileWithProgress(res.headers.location, destPath, onProgress, maxRedirects - 1));
        }
        if (res.statusCode >= 400) {
          res.resume();
          return reject(new Error(`Installer download failed (HTTP ${res.statusCode})`));
        }

        const totalBytes = Number(res.headers['content-length'] || 0);
        let receivedBytes = 0;
        const tmpPath = `${destPath}.part`;
        const out = fs.createWriteStream(tmpPath);

        res.on('data', (chunk) => {
          receivedBytes += chunk.length;
          if (onProgress) {
            const pct = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : null;
            onProgress({ receivedBytes, totalBytes, percent: pct });
          }
        });

        res.pipe(out);
        out.on('finish', () => {
          out.close(() => {
            try {
              fs.renameSync(tmpPath, destPath);
              resolve(destPath);
            } catch (err) {
              reject(err);
            }
          });
        });
        out.on('error', reject);
      }
    );
    req.setTimeout(60000, () => {
      req.destroy(new Error('Installer download timed out'));
    });
    req.on('error', reject);
  });
}

/**
 * Checks GitHub Releases API for a newer version than package.json version.
 */
async function checkForRemoteUpdate(overrideRepo = '') {
  const currentVersion = getCurrentVersion();
  const repo = getConfiguredRepo(overrideRepo);
  if (!repo || !repo.includes('/')) {
    return {
      configured: false,
      currentVersion,
      updateAvailable: false,
      repo: '',
      message: 'GitHub repository (owner/repo) is not configured yet.'
    };
  }

  const release = await fetchJson(`https://api.github.com/repos/${repo}/releases/latest`);
  const latestVersion = String(release.tag_name || release.name || '').replace(/^v/i, '').trim();
  const assets = Array.isArray(release.assets) ? release.assets : [];
  // Prefer NSIS Setup installer over portable so %APPDATA% & desktop shortcuts upgrade cleanly
  const installerAsset =
    assets.find(a => /setup.*\.exe$/i.test(a.name || '')) ||
    assets.find(a => /\.exe$/i.test(a.name || '')) ||
    null;

  const updateAvailable = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
  return {
    configured: true,
    repo,
    currentVersion,
    latestVersion,
    updateAvailable,
    releaseName: release.name || `v${latestVersion}`,
    releaseNotes: release.body || '',
    publishedAt: release.published_at || null,
    releasePageUrl: release.html_url || `https://github.com/${repo}/releases`,
    installerName: installerAsset?.name || null,
    installerSize: installerAsset?.size || 0,
    downloadUrl: installerAsset?.browser_download_url || null
  };
}

let activeDownloadState = {
  inProgress: false,
  percent: 0,
  receivedBytes: 0,
  totalBytes: 0,
  status: 'IDLE', // 'IDLE' | 'BACKING_UP' | 'DOWNLOADING' | 'READY' | 'ERROR'
  filePath: null,
  error: null
};

function getUpdateDownloadState() {
  return { ...activeDownloadState };
}

async function downloadInstallerToTemp(downloadUrl, filename, preBackupFn = null) {
  if (activeDownloadState.inProgress) {
    return getUpdateDownloadState();
  }
  activeDownloadState = {
    inProgress: true,
    percent: 0,
    receivedBytes: 0,
    totalBytes: 0,
    status: 'BACKING_UP',
    filePath: null,
    error: null
  };

  try {
    if (typeof preBackupFn === 'function') {
      await preBackupFn();
    }
    const updatesDir = path.join(os.tmpdir(), 'shrisaimotor-updates');
    if (!fs.existsSync(updatesDir)) {
      fs.mkdirSync(updatesDir, { recursive: true });
    }
    const safeName = path.basename(String(filename || 'Shrisaimotor_AutoStation_Update.exe')).replace(/[^a-zA-Z0-9._ -]/g, '_');
    const destPath = path.join(updatesDir, safeName);

    activeDownloadState.status = 'DOWNLOADING';
    await downloadFileWithProgress(downloadUrl, destPath, ({ receivedBytes, totalBytes, percent }) => {
      activeDownloadState.receivedBytes = receivedBytes;
      activeDownloadState.totalBytes = totalBytes;
      if (percent !== null) activeDownloadState.percent = percent;
    });

    activeDownloadState = {
      inProgress: false,
      percent: 100,
      receivedBytes: activeDownloadState.totalBytes || activeDownloadState.receivedBytes,
      totalBytes: activeDownloadState.totalBytes,
      status: 'READY',
      filePath: destPath,
      error: null
    };
    return getUpdateDownloadState();
  } catch (err) {
    activeDownloadState = {
      inProgress: false,
      percent: 0,
      receivedBytes: 0,
      totalBytes: 0,
      status: 'ERROR',
      filePath: null,
      error: err.message
    };
    throw err;
  }
}

module.exports = {
  getCurrentVersion,
  getConfiguredRepo,
  compareSemver,
  checkForRemoteUpdate,
  downloadInstallerToTemp,
  getUpdateDownloadState
};
