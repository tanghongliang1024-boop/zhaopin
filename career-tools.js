(() => {
  'use strict';
  const tools = window.CareerTools ||= {};
  const entries = [
    ['smart', '智能选岗', '按我的条件匹配岗位', '<path d="M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h8M9 3h7v4H9zM8 11h5M8 15h3"/><circle cx="18" cy="15.5" r="3.5"/><path d="m20.5 18 3 3"/>'],
    ['assessment', '职业测评', '探索适合的岗位方向', '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4"/>'],
    ['papers', '历年试卷', '查看试题与练习', '<path d="M6 4h12a1 1 0 0 1 1 1v16H7a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2Zm-2 14a3 3 0 0 1 3-3h12M10 4v6l2-1.5 2 1.5V4"/>'],
    ['resume', '简历优化', '对照岗位打磨经历', '<path d="M13 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v4M8 8h7M8 12h4m2 8 1-4 5-5 3 3-5 5-4 1Z"/>'],
    ['guide', '就业指导', '准备网申、笔试与面试', '<path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14M6 9l3 1m6 0 3-1"/>']
  ];
  const nav = document.getElementById('careerToolsNav');
  const dialog = document.getElementById('careerToolsDialog');
  const panel = document.getElementById('careerToolPanel');
  const title = document.getElementById('careerToolTitle');
  nav.innerHTML = entries.map(([id, label, description, paths]) =>
    '<button type="button" class="ct-entry ct-' + id + '" data-career-tool="' + id + '"><span class="ct-icon" aria-hidden="true"><svg viewBox="0 0 26 26">' + paths + '</svg></span><span class="ct-entry-copy"><strong>' + label + '</strong><small>' + description + '</small></span></button>'
  ).join('');

  function onPositions(action) {
    if (dialog.open) dialog.close();
    if (location.hash === '#positions') {
      action();
      return;
    }
    window.addEventListener('hashchange', () => requestAnimationFrame(action), {once:true});
    location.hash = 'positions';
  }

  function search(keyword) {
    onPositions(() => {
      const field = document.getElementById('search');
      field.value = keyword;
      field.dispatchEvent(new Event('input', {bubbles:true}));
      document.getElementById('results').scrollIntoView({block:'start'});
      field.focus({preventScroll:true});
    });
  }

  let smartLaunch = false;
  function navigate(view) {
    if (!['guide','tracking'].includes(view)) return;
    if (dialog.open) dialog.close();
    const target = view === 'guide' ? 'guideView' : 'results';
    const reveal = () => document.getElementById(target).scrollIntoView({block:'start'});
    if (location.hash === '#' + view) reveal();
    else {
      window.addEventListener('hashchange', () => requestAnimationFrame(reveal), {once:true});
      location.hash = view;
    }
  }
  function open(name, options = {}) {
    if (name === 'smart') {
      onPositions(() => {
        smartLaunch = true;
        const box = document.getElementById('eligibilityBox');
        box.open = true;
        box.scrollIntoView({block:'center'});
        box.querySelector('[name=year]')?.focus({preventScroll:true});
      });
      return;
    }
    if (typeof tools[name] !== 'function') return;
    title.textContent = entries.find(([id]) => id === name)[1];
    panel.replaceChildren();
    if (name === 'papers' && options.returnToPrep) {
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'ct-secondary';
      back.textContent = '返回岗位备考';
      back.onclick = () => {
        dialog.close();
        window.ExamPrep?.open(options.returnToPrep);
      };
      panel.append(back);
    }
    // Each visit gets its own event target, including navigation between tools.
    const view = document.createElement('div');
    panel.append(view);
    view.dataset.tool = name;
    tools[name](view, {open, search, navigate, ...options});
    if (!dialog.open) dialog.showModal();
    panel.scrollTop = 0;
    title.focus({preventScroll:true});
  }

  nav.addEventListener('click', event => {
    const entry = event.target.closest('[data-career-tool]');
    if (entry) open(entry.dataset.careerTool);
  });
  const savedTools = {assessment:'gaojiu:assessment:1',papers:'gaojiu:papers:1',guide:'gaojiu:stage-guide:1'};
  document.addEventListener('gaojiu:choices-changed', ({detail}) => {
    const view = panel.querySelector('[data-tool]'), name = view?.dataset.tool;
    if (!dialog.open || !savedTools[name]) return;
    if (detail?.keys && !detail.ownerChanged && !detail.keys.includes(savedTools[name])) return;
    tools[name](view, {open, search, navigate});
  });
  window.openGaojiuResume = () => open('resume');
  window.openGaojiuPapers = options => open('papers', options);
  dialog.querySelector('[data-close-tool]').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });
  dialog.addEventListener('close', () => { if (!dialog.open) panel.replaceChildren(); });
  document.getElementById('eligibilityPanel').addEventListener('submit', () => {
    if (smartLaunch) {
      smartLaunch = false;
      document.getElementById('results').scrollIntoView({block:'start'});
    }
  });
  // The recruitment data loader may finish after the toolbox itself.
  if (!document.querySelector('#eligibilityPanel form')) {
    const smart = nav.querySelector('[data-career-tool=smart]');
    smart.disabled = true;
    const observer = new MutationObserver(() => {
      if (document.querySelector('#eligibilityPanel form')) {
        smart.disabled = false;
        observer.disconnect();
      }
    });
    observer.observe(document.getElementById('eligibilityPanel'), {childList:true});
  }
})();
