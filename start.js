(() => {
  const app = document.currentScript.dataset.app;
  Promise.resolve(window.JOB_UPDATES_READY).finally(() => {
    const script = document.createElement('script');
    script.src = app;
    document.body.appendChild(script);
  });
})();
