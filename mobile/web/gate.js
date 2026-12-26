import { registeredAccount, latestVerification } from './access.js';

const account = window.GaojiuAccount;
const gate = document.querySelector('#app-account-gate');
const status = document.querySelector('#gate-status');
const form = document.querySelector('#gate-login');
const submit = form.querySelector('button');
const screen = document.querySelector('#app-screen');
let mountedUser = null;
let expiryTimer;
let expiresAt = 0;
const verification = latestVerification();
const issuer = window.GAOJIU_CLOUD?.url + '/auth/v1';
const keys = fetch('./mobile/auth-keys.json').then(response => response.json())
  .then(bundle => bundle.issuer === issuer ? bundle.jwks : undefined).catch(() => undefined);
let leaving = false;

function reset() {
  if (leaving) return;
  leaving = true;
  document.documentElement.style.visibility = 'hidden';
  location.reload();
}

async function activate(id) {
  const { adaptAccountDialog } = await import('./main.js');
  if (leaving || id !== account.user()?.id || Date.now() >= expiresAt) return reset();
  const content = screen.content;
  const scripts = [...content.querySelectorAll('script')];
  for (const script of scripts) script.remove();
  // The installed app serves local files through the WebView bridge. Finish
  // mounting the account controls first, then open one asset at a time.
  let startAssets;
  const ready = new Promise(resolve => { startAssets = resolve; });
  let queue, activeVisit;
  window.GaojiuBundledAssets = {
    enqueue(load, visit, decorative) {
      // A new route should never wait behind a file from a previous route.
      if (activeVisit !== visit) {
        activeVisit = visit;
        queue = ready;
      }
      const result = queue.then(() => {
        if (leaving || id !== account.user()?.id || Date.now() >= expiresAt)
          throw new Error('Account changed during local asset loading');
        return load();
      });
      // Artwork can wait for the controls, but a new action must not wait
      // for artwork. A failed read must not block the next request either.
      if (!decorative) queue = result.catch(() => {});
      return result;
    }
  };
  gate.remove();
  screen.replaceWith(content);
  for (const original of scripts) {
    if (leaving || id !== account.user()?.id || Date.now() >= expiresAt) return reset();
    const name = new URL(original.getAttribute('src'), document.baseURI).pathname.split('/').pop();
    if (name === 'account-service.js') {
      window.GaojiuChoices?.connect(account);
      continue;
    }
    if (name === 'account-config.js' || name.startsWith('supabase-')) continue;
    const script = document.createElement('script');
    for (const attribute of original.attributes) script.setAttribute(attribute.name, attribute.value);
    script.async = false;
    await new Promise((resolve, reject) => {
      script.addEventListener('load', resolve, {once:true});
      script.addEventListener('error', reject, {once:true});
      document.body.append(script);
    });
  }
  adaptAccountDialog();
  startAssets();
}

async function update() {
  if (leaving) return;
  const session = account.sessionDetails();
  if (mountedUser && (session?.id !== mountedUser || Date.now() >= expiresAt)) return reset();
  if (!session) {
    verification.cancel();
    status.textContent = '';
    return;
  }
  const claims = await verification.run(async () => {
    try { return await account.verifiedClaims(await keys); }
    catch { return null; }
  });
  if (claims === undefined || leaving) return;
  const id = registeredAccount(account.sessionDetails(), claims, issuer, Date.now());
  if (!id) {
    if (mountedUser) return reset();
    status.textContent = '请联网后使用已验证的邮箱重新登录。';
    return;
  }
  clearTimeout(expiryTimer);
  expiresAt = claims.exp * 1000;
  expiryTimer = setTimeout(update, Math.min(expiresAt - Date.now() + 1, 2147483647));
  if (mountedUser) return;
  mountedUser = id;
  void activate(id).catch(() => {
    if (leaving) return;
    document.body.replaceChildren();
    const retry = document.createElement('button');
    retry.textContent = '页面未能加载，点击重试';
    retry.onclick = () => location.reload();
    document.body.append(retry);
  });
}

window.addEventListener('pagehide', () => { document.documentElement.style.visibility='hidden'; });
window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && account) update(); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true;
  status.textContent = '正在登录…';
  try {
    await account.signIn(form.querySelector('[type=email]').value.trim(), form.querySelector('[type=password]').value);
    await update();
  } catch (error) {
    status.textContent = error?.message || '登录失败，请检查网络后重试。';
  } finally { submit.disabled = false; }
});
if (account) {
  account.subscribe(update);
  account.ready().then(update).catch(() => { status.textContent = '暂时无法恢复会话，请联网后登录。'; });
  submit.disabled = false;
} else {
  status.textContent = '账号组件加载失败，请重新打开应用。';
}
