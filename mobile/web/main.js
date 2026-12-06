import { mountDownloads } from './documents.js';
import { consumeDialogBack } from './navigation.js';

if (window.Capacitor?.getPlatform() === 'android') {
  mountDownloads(document, window.Capacitor.Plugins.GaojiuDocuments);
  document.addEventListener('gaojiu:back', event => {
    const dialog = document.activeElement?.closest('dialog[open]') ?? Array.from(document.querySelectorAll('dialog[open]')).at(-1);
    consumeDialogBack(dialog, event);
  });
}

// Email links must open in the browser that initiated the PKCE flow.
// Password sign-in and the user's workspace stay in the installed app.
export function adaptAccountDialog() {
  document.querySelector('[data-android-download]')?.remove();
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
}
