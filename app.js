(() => {
  'use strict';
  const manifest = window.MEDCHEM_MANIFEST;
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const storage = {
    get(key) { try { return localStorage.getItem('medchem-' + key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem('medchem-' + key, String(value)); } catch { /* Private browsing still works. */ } }
  };
  const pending = new Map();
  const courses = manifest.courses;
  const byId = new Map(courses.map(c => [c.id, c]));
  let activeCourse = null;
  let activeSection = null;
  let renderToken = 0;
  let searchToken = 0;
  let searchTimer;
  let font = Math.max(16, Math.min(24, Number(storage.get('font')) || 18));
  document.documentElement.style.setProperty('--reading-size', font + 'px');
  const dark = storage.get('theme') === 'dark' || (!storage.get('theme') && matchMedia('(prefers-color-scheme:dark)').matches);
  document.body.classList.toggle('dark', dark);
  function themeLabel() { $('theme').setAttribute('aria-label', document.body.classList.contains('dark') ? '밝은 화면으로 전환' : '어두운 화면으로 전환'); }
  themeLabel();

  function loadScript(key, src, ready) {
    if (ready()) return Promise.resolve(ready());
    if (pending.has(key)) return pending.get(key);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => ready() ? resolve(ready()) : reject(new Error('empty-content'));
      script.onerror = () => { script.remove(); pending.delete(key); reject(new Error('load-failed')); };
      document.head.append(script);
    });
    pending.set(key, promise);
    return promise;
  }
  const loadCourse = course => loadScript(course.id, course.file, () => window.MEDCHEM_CONTENT?.[course.id]);
  const firstSection = course => course.sections.find(s => s.kind === 'page') || course.sections.find(s => s.kind !== 'intro') || course.sections[0];
  const routeFor = (course, section, query = '') => '#' + course.id + '/' + section.id + (query ? '?q=' + encodeURIComponent(query) : '');
  const courseName = course => course.lecture ? course.lecture + '강' : course.title;

  function renderLectureNav(id) {
    $('lecture-nav').innerHTML = courses.filter(c => c.lecture).map(c => `<a class="lecture-link ${id === c.id ? 'active' : ''}" href="${routeFor(c, firstSection(c))}" ${id === c.id ? 'aria-current="page"' : ''}><span class="num">${c.lecture}</span><span>${esc(c.title)}</span></a>`).join('');
    $('extra-nav').innerHTML = courses.filter(c => !c.lecture).map(c => `<a class="extra-link ${id === c.id ? 'active' : ''}" href="${routeFor(c, firstSection(c))}" ${id === c.id ? 'aria-current="page"' : ''}>${esc(c.title)}</a>`).join('');
  }
  function renderPageNav(filter = '') {
    if (!activeCourse) return;
    const query = filter.trim().toLocaleLowerCase();
    const sections = activeCourse.sections.filter(s => (`${s.page ?? ''} ${s.title}`).toLocaleLowerCase().includes(query));
    $('page-nav').innerHTML = sections.map(s => `<a class="page-link ${activeSection === s.id ? 'active' : ''}" href="${routeFor(activeCourse, s)}" ${activeSection === s.id ? 'aria-current="page"' : ''}><span>${s.page ? 'p.' + s.page : s.kind === 'intro' ? '메모' : '보충'}</span>${esc(s.title)}</a>`).join('') || '<p class="source-note">맞는 페이지가 없어요.</p>';
    $('page-count').textContent = activeCourse.pages ? activeCourse.pages + '개 쪽 해설' : activeCourse.sections.length + '개 주제';
  }
  function closeMobileMenu() {
    document.querySelector('.sidebar').classList.remove('open');
    $('mobile-menu').setAttribute('aria-expanded', 'false');
  }
  function showHome() {
    document.body.classList.remove('is-reading');
    activeCourse = null;
    activeSection = null;
    renderLectureNav(null);
    $('page-navigation').hidden = true;
    $('reading-aside').hidden = true;
    $('main').className = 'home-view';
    document.title = '의약화학의 기초 | 페이지별 상세 노트';
    const saved = storage.get('last');
    const validSaved = saved && /^#(?:lecture-1[0-9]|kras|quiz|foundation)\/[a-z0-9]+$/.test(saved);
    const card = c => `<a class="course-card" href="${routeFor(c, firstSection(c))}"><small>${c.lecture ? 'LECTURE ' + c.lecture : 'REFERENCE'}</small><h3>${esc(c.title)}</h3><p>${esc(c.subtitle)}</p><span class="card-meta">${c.pages ? 'PPT ' + c.pages + '개 페이지 해설' : c.sections.length + '개 주제'}${c.tables ? ' · 비교표 ' + c.tables + '개' : ''}</span></a>`;
    $('main').innerHTML = `<section class="home-hero"><p class="eyebrow">MEDICINAL CHEMISTRY / 10–19</p><h1>기전을 이해하고,<br>설계의 이유를 읽다.</h1><p class="lead">PPT 한 쪽씩, 교수님 설명과 약물별 기전을<br>교재 보충·비교표와 함께 연결하는 상세 노트.</p><div class="hero-actions"><a class="button primary" href="${routeFor(courses[0], firstSection(courses[0]))}">10강부터 읽기</a>${validSaved ? `<a class="button" href="${esc(saved)}">읽던 페이지 이어보기</a>` : ''}<button id="home-search">약물·기전 검색</button></div><div class="stats"><div class="stat"><b>10</b><small>강의별 상세 정리</small></div><div class="stat"><b>${manifest.pages}</b><small>PPT 페이지 해설</small></div><div class="stat"><b>${manifest.tables}</b><small>원문 비교표</small></div></div></section><section class="home-section"><h2>강의별로 읽기</h2><div class="course-grid">${courses.filter(c => c.lecture).map(card).join('')}</div></section><section class="home-section"><h2>기초와 복습 연결하기</h2><div class="course-grid">${courses.filter(c => !c.lecture).map(card).join('')}</div></section><section class="home-note"><p><strong>쪽수와 강의 번호</strong><br>구글 문서의 강의별 최종 정리를 기준으로 구성했어요. 19강은 SAR 강의이며 원본 파일명은 Lecture 20.pdf예요. KRAS는 별도 학습 항목에서 읽을 수 있어요.</p><p>PPT 페이지 순서를 유지하고, 교수님 설명과 교재 보충을 해당 페이지 안에 모았어요. 문서 상단의 기존 필기는 각 강의의 ‘개요와 수업 필기’에서 확인할 수 있어요.</p></section><footer class="page-footer">구글 문서 반영일 ${manifest.updated} · 개인 학습 노트<br>분자 구조·그림 자체는 원자료를 함께 확인하세요.</footer>`;
    $('home-search').addEventListener('click', openSearch);
    window.scrollTo(0, 0);
  }
  function pageLabel(section) {
    if (section.page) return 'PPT p.' + section.page;
    return section.kind === 'intro' ? '수업 필기' : section.kind === 'review' ? '복습' : '보충 노트';
  }
  function buildToc() {
    const headings = [...$('reader').querySelectorAll('h3')];
    $('reading-aside').hidden = headings.length < 2;
    if (headings.length < 2) return;
    $('reading-aside').innerHTML = '<p>이 페이지에서</p>' + headings.map((h, i) => `<button data-toc="${i}">${esc(h.textContent)}</button>`).join('');
    $('reading-aside').querySelectorAll('[data-toc]').forEach(b => b.addEventListener('click', () => headings[Number(b.dataset.toc)].scrollIntoView({behavior:'smooth', block:'start'})));
  }
  function highlight(query) {
    if (!query || query.length < 2) return;
    const root = $('reader');
    const needle = query.toLocaleLowerCase();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode:n => n.nodeValue.toLocaleLowerCase().includes(needle) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT});
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue;
      const lower = text.toLocaleLowerCase();
      const fragment = document.createDocumentFragment();
      let cursor = 0, hit;
      while ((hit = lower.indexOf(needle, cursor)) !== -1) {
        fragment.append(document.createTextNode(text.slice(cursor, hit)));
        const mark = document.createElement('mark');
        mark.textContent = text.slice(hit, hit + query.length);
        fragment.append(mark);
        cursor = hit + query.length;
      }
      fragment.append(document.createTextNode(text.slice(cursor)));
      node.replaceWith(fragment);
    }
    requestAnimationFrame(() => root.querySelector('mark')?.scrollIntoView({block:'center'}));
  }
  async function render() {
    const token = ++renderToken;
    closeMobileMenu();
    const raw = location.hash.slice(1);
    if (!raw || raw === 'home' || raw === 'main') { showHome(); return; }
    const [path, queryString = ''] = raw.split('?');
    let [id, sectionId] = path.split('/');
    if (id === 'lecture-20') id = 'lecture-19';
    const course = byId.get(id);
    if (!course) { showHome(); return; }
    if (['core','compare'].includes(sectionId)) sectionId = firstSection(course).id;
    if (sectionId === 'review') sectionId = course.sections.find(s => s.kind === 'review')?.id;
    const all = sectionId === 'all';
    const selected = all ? null : course.sections.find(s => s.id === sectionId) || firstSection(course);
    const query = new URLSearchParams(queryString).get('q') || '';
    activeCourse = course;
    document.body.classList.add('is-reading');
    activeSection = all ? 'all' : selected.id;
    $('main').className = '';
    $('main').innerHTML = '<p class="loading" role="status">상세 해설을 불러오고 있어요.</p>';
    renderLectureNav(course.id);
    $('page-filter').value = '';
    $('page-navigation').hidden = false;
    renderPageNav();
    $('reading-aside').hidden = true;
    try {
      const detail = await loadCourse(course);
      if (token !== renderToken) return;
      const section = all ? null : detail.sections.find(s => s.id === selected.id);
      const index = all ? -1 : course.sections.findIndex(s => s.id === section.id);
      const prev = course.sections[index - 1];
      const next = course.sections[index + 1];
      const position = selected?.page ? `${course.sections.filter(s => s.kind === 'page').findIndex(s => s.id === selected.id) + 1} / ${course.pages}` : `${index + 1} / ${course.sections.length}`;
      document.title = `${courseName(course)} ${all ? '전체 읽기' : pageLabel(section) + ' ' + section.title} | 의약화학 노트`;
      const intro = course.sections.find(s => s.kind === 'intro');
      const introNote = section?.kind === 'intro' && course.lecture ? '<p class="memo-note">구글 문서 상단의 수업 필기와 강의 개요를 모아 두었어요. 보정된 상세 기전과 수치는 각 PPT 페이지 해설을 함께 확인하세요.</p>' : '';
      const heading = all ? '강의 전체 이어 읽기' : section.title;
      const content = all ? detail.sections.map(s => `<section class="all-section"><p class="page-label"><b>${pageLabel(s)}</b></p><h2>${esc(s.title)}</h2>${s.html}</section>`).join('') : introNote + section.html;
      $('main').innerHTML = `<header class="course-header"><p class="eyebrow">${course.lecture ? 'LECTURE ' + course.lecture : 'REFERENCE NOTES'}</p><a class="course-title" href="${routeFor(course, firstSection(course))}">${esc(course.title)}</a><p class="course-description">${esc(course.subtitle)}</p><div class="reader-tools"><a class="${all ? '' : 'selected'}" href="${routeFor(course, firstSection(course))}">한 쪽씩 읽기</a><a class="${all ? 'selected' : ''}" href="#${course.id}/all">전체 이어 읽기</a>${intro ? `<a href="${routeFor(course, intro)}">개요와 수업 필기</a>` : ''}<button id="copy-link">주소 복사</button><button id="print-page">인쇄</button></div></header><p class="page-label"><b>${all ? 'ALL NOTES' : pageLabel(section)}</b><span class="page-position">${all ? (course.pages ? 'PPT ' + course.pages + '개 페이지와 보충' : course.sections.length + '개 주제') : position}</span></p><h1 tabindex="-1">${esc(heading)}</h1><article id="reader" class="reading">${content}</article>${all ? '' : `<nav class="pager" aria-label="이전과 다음 페이지">${prev ? `<a href="${routeFor(course, prev)}"><small>이전 ${pageLabel(prev)}</small>${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="${routeFor(course, next)}"><small>다음 ${pageLabel(next)}</small>${esc(next.title)}</a>` : '<span></span>'}</nav>`}<footer class="page-footer">교수님 설명·약물별 기전·교재 보충을 함께 반영한 상세 노트<br><a href="${esc(course.sourceUrl)}" target="_blank" rel="noopener noreferrer">해당 강의의 구글 문서 보기</a> · 반영일 ${manifest.updated}</footer>`;
      $('copy-link').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(location.href); toast('현재 페이지 주소를 복사했어요.'); }
        catch { toast('주소창에서 현재 주소를 복사해 주세요.'); }
      });
      $('print-page').addEventListener('click', () => window.print());
      buildToc();
      if (!all) storage.set('last', routeFor(course, selected));
      $('main').querySelector('h1').focus({preventScroll:true});
      window.scrollTo(0, 0);
      highlight(query);
    } catch {
      if (token !== renderToken) return;
      $('main').innerHTML = '<section class="error-box"><h1>노트를 불러오지 못했어요.</h1><p>연결 상태를 확인한 뒤 다시 시도해 주세요.</p><button id="retry-load">다시 불러오기</button></section>';
      $('retry-load').addEventListener('click', render);
    }
  }
  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { $('toast').hidden = true; }, 2500);
  }
  function openSearch() {
    $('search-dialog').showModal();
    $('global-search').focus();
  }
  function closeSearch() {
    searchToken++;
    clearTimeout(searchTimer);
    $('search-dialog').close();
  }
  function matchSnippet(text, query) {
    const clean = text.replace(/\s+/g, ' ');
    const at = clean.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
    const begin = Math.max(0, at - 42);
    const clipped = clean.slice(begin, begin + 155);
    const local = clipped.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
    const prefix = begin ? '…' : '';
    const suffix = begin + clipped.length < clean.length ? '…' : '';
    return prefix + (local < 0 ? esc(clipped) : esc(clipped.slice(0, local)) + '<mark>' + esc(clipped.slice(local, local + query.length)) + '</mark>' + esc(clipped.slice(local + query.length))) + suffix;
  }
  async function search() {
    const token = ++searchToken;
    const query = $('global-search').value.trim();
    if (query.length < 2) {
      $('search-results').innerHTML = '';
      $('search-status').textContent = '두 글자 이상 입력하면 전체 설명에서 찾아요.';
      return;
    }
    $('search-status').textContent = '전체 강의와 보충 노트에서 찾고 있어요.';
    try {
      const data = await loadScript('search-index', 'data/search.js?v=2', () => window.MEDCHEM_SEARCH);
      if (token !== searchToken) return;
      const needle = query.toLocaleLowerCase();
      const matches = data.filter(s => (s.title + ' ' + s.text).toLocaleLowerCase().includes(needle));
      matches.sort((a,b) => Number(b.title.toLocaleLowerCase().includes(needle)) - Number(a.title.toLocaleLowerCase().includes(needle)));
      $('search-status').textContent = matches.length ? `${matches.length}개 페이지·주제에서 찾았어요.${matches.length > 60 ? ' 먼저 60개를 표시해요.' : ''}` : '일치하는 내용이 없어요. 다른 약물명이나 핵심 단어로 찾아보세요.';
      $('search-results').innerHTML = matches.slice(0,60).map((s,i) => `<button class="search-result" data-search-index="${i}"><small>${esc(courseName(byId.get(s.course)))}${s.page ? ' · PPT p.' + s.page : ''}</small><b>${esc(s.title)}</b><p>${matchSnippet(s.text,query)}</p></button>`).join('');
      $('search-results').querySelectorAll('[data-search-index]').forEach(button => button.addEventListener('click', () => {
        const result = matches[Number(button.dataset.searchIndex)];
        closeSearch();
        const hash = routeFor(byId.get(result.course), {id:result.section}, query);
        if (location.hash === hash) render(); else location.hash = hash;
      }));
    } catch {
      if (token === searchToken) $('search-status').textContent = '검색 자료를 불러오지 못했어요. 연결을 확인한 뒤 다시 입력해 주세요.';
    }
  }

  $('source-link').href = manifest.sourceUrl;
  $('search-open').addEventListener('click', openSearch);
  $('search-close').addEventListener('click', closeSearch);
  $('search-dialog').addEventListener('cancel', () => { searchToken++; clearTimeout(searchTimer); });
  $('global-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(search, 200); });
  $('page-filter').addEventListener('input', event => renderPageNav(event.target.value));
  $('mobile-menu').addEventListener('click', () => {
    const open = document.querySelector('.sidebar').classList.toggle('open');
    $('mobile-menu').setAttribute('aria-expanded', String(open));
  });
  $('theme').addEventListener('click', () => {
    document.body.classList.toggle('dark');
    storage.set('theme', document.body.classList.contains('dark') ? 'dark' : 'light');
    themeLabel();
  });
  function changeFont(delta) {
    font = Math.max(16, Math.min(24, font + delta));
    storage.set('font', font);
    document.documentElement.style.setProperty('--reading-size', font + 'px');
  }
  $('font-smaller').addEventListener('click', () => changeFont(-1));
  $('font-larger').addEventListener('click', () => changeFont(1));
  document.addEventListener('keydown', event => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
    if (event.key === '/' && !typing && !$('search-dialog').open) { event.preventDefault(); openSearch(); }
  });
  window.addEventListener('hashchange', render);
  render();
})();
