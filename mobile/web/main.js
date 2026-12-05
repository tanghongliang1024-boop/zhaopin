import { mountDownloads } from './documents.js';
import { handleBack } from './navigation.js';

document.querySelector('[data-android-download]')?.remove();

const app = window.Capacitor?.Plugins.App;
if (app && window.Capacitor.getPlatform() === 'android') {
  mountDownloads(document, window.Capacitor.Plugins.GaojiuDocuments);
  app.addListener('backButton', ({ canGoBack }) => {
    handleBack({
      dialog: Array.from(document.querySelectorAll('dialog[open]')).at(-1),
      canGoBack,
      back: () => history.back(),
      minimize: () => app.minimizeApp(),
    });
  });
}

// Email links must open in the browser that initiated the PKCE flow.
// Password sign-in and the user's workspace stay in the installed app.
const login = document.querySelector('#accountDialog [data-login]');
if (login) {
  login.querySelector('[data-mode="signup"]').hidden = true;
  login.querySelector('[data-recover]').hidden = true;
  login.querySelector('[data-resend]').hidden = true;
  const help = document.createElement('a');
  help.href = 'https://tanghongliang1024-boop.github.io/zhaopin/index.html#my';
  help.textContent = '在浏览器注册、验证邮箱或找回密码';
  login.append(help);
}
