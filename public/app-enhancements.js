pages.admin = 'لوحة الموظف';
pages['employee-add-movie'] = 'إضافة فيلم وعرض';

let catalogLanguage = null;
let posterLoadSignature = '';

function genreLabel(value) {
  const translations = {
    action: 'أكشن', adventure: 'مغامرة', animation: 'رسوم متحركة', biography: 'سيرة ذاتية', comedy: 'كوميديا',
    crime: 'جريمة', documentary: 'وثائقي', drama: 'دراما', family: 'عائلي', fantasy: 'فانتازيا', history: 'تاريخي',
    horror: 'رعب', music: 'موسيقى', mystery: 'غموض', romance: 'رومانسي', 'science fiction': 'خيال علمي',
    scifi: 'خيال علمي', thriller: 'إثارة', war: 'حرب', western: 'ويسترن', '2d atmos': '2D ATMOS',
  };
  return String(value || 'فيلم').split(/\s*,\s*/).map((part) => translations[part.toLowerCase()] || part).join('، ');
}

function genreValues() {
  return [...new Set(state.movies.map((movie) => String(movie.genre || '').trim()).filter(Boolean))];
}

function filteredLocalMovies() {
  const query = String(state.query || '').trim().toLocaleLowerCase();
  return state.movies.filter((movie) => {
    const searchable = [movie.title, movie.oracleTitle, movie.original_title, movie.genre].filter(Boolean).join(' ').toLocaleLowerCase();
    return (!query || searchable.includes(query)) && (state.genre === 'الكل' || String(movie.genre || '') === state.genre);
  });
}

function discover() {
  const genres = genreValues();
  const items = filteredLocalMovies();
  return '<div class="page-intro"><h1>اكتشف الأفلام</h1><p>الأفلام المسجلة في قاعدة بيانات السينما.</p></div><div class="toolbar"><input id="page-search" class="filter-input" placeholder="ابحث عن فيلم..." value="' + esc(state.query) + '"><select id="genre-filter" class="filter-input"><option value="الكل"' + (state.genre === 'الكل' ? ' selected' : '') + '>كل التصنيفات</option>' + genres.map((genre) => '<option value="' + esc(genre) + '"' + (state.genre === genre ? ' selected' : '') + '>' + esc(genreLabel(genre)) + '</option>').join('') + '</select><select id="sort-filter" class="filter-input"><option value="popular">الأكثر شعبية</option><option value="rating">الأعلى تقييمًا</option><option value="newest">الأحدث إصدارًا</option></select></div>' + (state.moviesLoading ? '<div class="loading-panel">جارٍ تحميل أفلام قاعدة البيانات...</div>' : '<div class="grid-cards">' + (items.map(card).join('') || '<div class="empty-state">لا توجد أفلام في قاعدة البيانات تطابق البحث والتصنيف.</div>') + '</div>');
}

function home() {
  const movie = state.movies[0];
  const cinemaCards = state.cinemas.slice(0, 3).map((cinema) => '<article class="cinema-card"><span class="cinema-icon">⌖</span><div><strong>' + esc(cinema.CINEMA_NAME) + '</strong><small>' + esc(cinema.LOCATION || cinema.CITY || 'جيزان') + ' · ' + Number(cinema.HALL_COUNT || 0) + ' قاعة</small></div><span class="cinema-arrow">←</span></article>').join('');
  if (state.moviesLoading && !movie) return '<div class="page-intro"><h1>الرئيسية</h1></div><div class="loading-panel">جارٍ تحميل أفلام قاعدة البيانات...</div>';
  if (!movie) return '<section class="hero"><div class="hero-inner"><div class="eyebrow"><i></i>سينمات جيزان</div><h1>أفلام قاعدة السينما</h1><p class="hero-copy">تظهر هنا الأفلام المسجلة في قاعدة بيانات السينما.</p><button class="btn btn-primary" data-page="discover">اكتشف الأفلام <span>←</span></button></div></section><section class="section"><div class="empty-state">تعذر تحميل أفلام قاعدة البيانات حاليًا.</div></section>';
  const genres = genreValues();
  return '<section class="hero" style="background-image:url(\'' + esc(backdrop(movie)) + '\')"><div class="hero-inner"><div class="eyebrow"><i></i>أفلام السينما</div><h1>' + esc(movie.title) + '</h1><div class="hero-meta"><span class="rating">★ ' + esc(movie.score) + '</span><span class="dot-sep">•</span><span>' + esc(movie.year) + '</span><span class="dot-sep">•</span><span>' + esc(genreLabel(movie.genre)) + '</span></div><p class="hero-copy">' + esc(movie.overview) + '</p><div class="button-row"><button class="btn btn-primary" data-movie="' + esc(movie.id) + '">تفاصيل الفيلم <span>←</span></button><button class="btn btn-outline" data-fav="' + esc(movie.id) + '">♡ أضف إلى قائمتي</button></div></div></section>' + shelf('أفلام السينما', state.movies.slice(0, 7), 'الأفلام المسجلة في قاعدة البيانات') + shelf('أفلام أخرى', state.movies.slice(7, 14)) + '<section class="section"><div class="section-heading"><div><h2>استكشف حسب النوع</h2></div></div><div class="genre-row">' + genres.map((genre) => '<button class="chip" data-genre="' + esc(genre) + '">' + esc(genreLabel(genre)) + '</button>').join('') + '</div></section><section class="section"><div class="section-heading"><div><h2>سينمات قريبة منك</h2><p>اختر وجهتك السينمائية في جيزان</p></div><button class="text-link" data-page="cinemas">كل السينمات ←</button></div><div class="cinema-strip">' + (cinemaCards || '<div class="empty-state">استكشف سينمات جيزان المشاركة.</div>') + '</div></section>';
}

async function loadTrending() {
  state.moviesLoading = true;
  state.catalogPostersLoaded = false;
  posterLoadSignature = '';
  render();
  try {
    const health = await api('/health');
    if (!health.oracleConfigured) throw new Error('قاعدة بيانات السينما غير متصلة.');
    const catalog = await api('/catalog/movies?language=' + state.tmdbLanguage);
    state.movies = (catalog.items || []).map(mapMovie);
    catalogLanguage = state.tmdbLanguage;
    state.tmdb = health.tmdbConfigured;
  } catch (error) {
    state.movies = [];
    state.tmdb = false;
    state.moviesLoadError = error.data?.error || error.message;
  } finally {
    state.moviesLoading = false;
    render();
  }
  if (state.movies.length) loadCatalogPosters();
}

async function loadCatalogPosters() {
  const language = state.tmdbLanguage;
  const signature = language + ':' + state.movies.map((movie) => movie.movieId).join('|');
  if (!state.movies.length || posterLoadSignature === signature) return;
  posterLoadSignature = signature;
  try {
    const result = await api('/catalog/posters?language=' + encodeURIComponent(language));
    if (language !== state.tmdbLanguage || posterLoadSignature !== signature) return;
    for (const poster of result.items || []) {
      const movie = state.movies.find((item) => String(item.movieId) === String(poster.movieId));
      if (!movie) continue;
      if (poster.poster_path) movie.poster_path = poster.poster_path;
      if (poster.backdrop_path) movie.backdrop_path = poster.backdrop_path;
      if (poster.tmdbId) movie.tmdbId = poster.tmdbId;
      if (poster.title && poster.matchStatus === 'matched') movie.title = poster.title;
      if (poster.year) movie.year = poster.year;
      if (poster.release_date) movie.release_date = poster.release_date;
      if (poster.overview) movie.overview = poster.overview;
      if (poster.vote_average != null) movie.score = Number(poster.vote_average).toFixed(1);
      if (poster.runtime) movie.runtime = poster.runtime;
      if (poster.genres?.length) movie.tmdbGenres = poster.genres;
      if (poster.original_title) movie.original_title = poster.original_title;
    }
  } catch {
    posterLoadSignature = signature;
  } finally {
    if (language === state.tmdbLanguage && posterLoadSignature === signature) {
      state.catalogPostersLoaded = true;
      render();
    }
  }
}

const movieDetailCache = new Map();
const movieDetailQueue = [];
let movieDetailWorkers = 0;
let warmupSignature = '';
let movieOpenRequest = 0;

function movieDetailKey(movie, language = state.tmdbLanguage) {
  const id = movie.movieId || movie.tmdbId || movie.id;
  return id == null ? null : language + ':' + (movie.movieId ? 'local:' : 'tmdb:') + id;
}

async function fetchMovieDetails(movie, language) {
  const tmdbId = movie.tmdbId || movie.id;
  const query = '?language=' + encodeURIComponent(language);
  const detailRequest = movie.movieId
    ? api('/catalog/movies/' + encodeURIComponent(movie.movieId) + query)
    : api('/movies/' + encodeURIComponent(tmdbId) + query);
  const ratingsRequest = !movie.movieId && tmdbId
    ? api('/mdblist/ratings/' + encodeURIComponent(tmdbId)).catch(() => null)
    : Promise.resolve(null);
  const [details, ratings] = await Promise.all([detailRequest, ratingsRequest]);
  return {
    ...movie,
    ...details,
    id: movie.id,
    movieId: movie.movieId,
    tmdbId: details.tmdbId || tmdbId,
    externalRatings: details.externalRatings || ratings || null,
  };
}

function queueMovieDetails(movie, prioritize = false) {
  const key = movieDetailKey(movie);
  if (!key) return Promise.reject(new Error('Movie identifier is missing'));
  const existing = movieDetailCache.get(key);
  if (existing) {
    if (prioritize && !existing.started) {
      const index = movieDetailQueue.indexOf(existing);
      if (index > 0) {
        movieDetailQueue.splice(index, 1);
        movieDetailQueue.unshift(existing);
      }
    }
    return existing.promise;
  }
  let resolveEntry;
  let rejectEntry;
  const entry = {
    key,
    movie: { ...movie },
    language: state.tmdbLanguage,
    started: false,
    promise: new Promise((resolve, reject) => { resolveEntry = resolve; rejectEntry = reject; }),
    resolve: resolveEntry,
    reject: rejectEntry,
  };
  movieDetailCache.set(key, entry);
  if (prioritize) movieDetailQueue.unshift(entry);
  else movieDetailQueue.push(entry);
  pumpMovieDetails();
  return entry.promise;
}

function pumpMovieDetails() {
  while (movieDetailWorkers < 2 && movieDetailQueue.length) {
    const entry = movieDetailQueue.shift();
    if (entry.started) continue;
    entry.started = true;
    movieDetailWorkers++;
    fetchMovieDetails(entry.movie, entry.language)
      .then(entry.resolve)
      .catch((error) => {
        if (movieDetailCache.get(entry.key) === entry) movieDetailCache.delete(entry.key);
        entry.reject(error);
      })
      .finally(() => {
        movieDetailWorkers--;
        pumpMovieDetails();
      });
  }
}

function scheduleMovieWarmup() {
  if (!state.catalogPostersLoaded) return;
  const movies = state.movies.filter((movie) => movie.movieId).slice(0, 6);
  if (!movies.length) return;
  const signature = state.tmdbLanguage + ':' + movies.map((movie) => movieDetailKey(movie)).join('|');
  if (signature === warmupSignature) return;
  warmupSignature = signature;
  const language = state.tmdbLanguage;
  const warm = () => Promise.all(movies.map((movie) => queueMovieDetails(movie).catch(() => null))).then((details) => {
    if (language !== state.tmdbLanguage) return;
    details.forEach((detail) => {
      if (!detail) return;
      const target = state.movies.find((movie) => String(movie.movieId) === String(detail.movieId));
      if (target) Object.assign(target, detail, { id: target.id, movieId: target.movieId, oracleTitle: target.oracleTitle });
    });
    render();
  });
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 1200 });
  else window.setTimeout(warm, 250);
}

function backdrop(movie) {
  return movie.backdrop_path ? TMDB_IMG + 'w1280' + movie.backdrop_path : TMDB_IMG + 'w1280' + (movie.backdrop || '');
}

function syncLanguageButton() {
  const button = document.querySelector('#tmdb-language-toggle');
  if (!button) return;
  button.querySelector('.language-code').textContent = state.tmdbLanguage === 'en' ? 'EN' : 'AR';
  button.setAttribute('aria-label', 'تغيير لغة بيانات الأفلام');
  button.setAttribute('aria-checked', String(state.tmdbLanguage === 'en'));
  button.title = 'تغيير لغة بيانات الأفلام';
}

function syncNavigation() {
  const employee = state.currentUser?.type === 'employee';
  document.querySelectorAll('[data-nav-role]').forEach((link) => {
    link.hidden = link.dataset.navRole === 'employee' ? !employee : employee;
  });
  const avatar = document.querySelector('.avatar');
  if (avatar) {
    avatar.textContent = state.currentUser?.firstName?.trim()?.[0] || 'ع';
    avatar.title = state.currentUser ? 'حسابي' : 'تسجيل الدخول';
  }
}

function render() {
  titleEl.textContent = pages[state.page] || 'الرئيسية';
  document.querySelectorAll('.nav-link').forEach((link) => link.classList.toggle('active', link.dataset.page === state.page));
  view.innerHTML = state.page === 'home' ? home()
    : state.page === 'discover' ? discover()
    : state.page === 'cinemas' ? cinemas()
    : state.page === 'bookings' ? bookings()
    : state.page === 'favorites' ? favorites()
    : state.page === 'settings' ? settings()
    : state.page === 'about' ? about()
    : state.page === 'profile' ? profile()
    : state.page === 'admin' ? admin()
    : state.page === 'employee-add-movie' ? employeeAddMovie()
    : state.page === 'detail' && state.selected ? detail(state.selected)
    : state.page === 'showtimes' && state.selected ? showtimes(state.selected)
    : state.page === 'seats' ? seatSelection()
    : home();
  syncNavigation();
  syncLanguageButton();
  scheduleMovieWarmup();
  if (state.page === 'showtimes' && state.selectedShowtimeDate) {
    requestAnimationFrame(() => document.querySelector('.showtime-date.selected')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }));
  }
}

function go(page) {
  if (!pages[page] && !['detail', 'showtimes'].includes(page)) return;
  state.page = page;
  view.classList.remove('view-enter');
  render();
  requestAnimationFrame(() => view.classList.add('view-enter'));
  document.querySelector('.sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function showNotice(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle('error', isError);
  notice.classList.add('show');
  clearTimeout(window.mashhadNoticeTimer);
  window.mashhadNoticeTimer = setTimeout(() => notice.classList.remove('show'), 3500);
}

function card(movie) {
  const id = String(movie.id);
  const saved = state.favorites.includes(id);
  const score = movie.score && movie.score !== '—' ? '<span class="card-score">★ ' + esc(movie.score) + '</span>' : '';
  return '<article class="movie-card" data-movie="' + esc(id) + '"><div class="poster-wrap"><img loading="lazy" decoding="async" src="' + esc(poster(movie, 'w342')) + '" onerror="this.onerror=null;this.src=\'/poster-placeholder.svg\'" alt="بوستر ' + esc(movie.title) + '"><button type="button" class="fav-button ' + (saved ? 'saved' : '') + '" data-fav="' + esc(id) + '" aria-label="' + (saved ? 'إزالة من' : 'إضافة إلى') + ' المفضلة">' + (saved ? '♥' : '♡') + '</button>' + score + '</div><div class="movie-title">' + esc(movie.title) + '</div><div class="movie-sub">' + esc(movie.year) + ' <span class="dot-sep">·</span> ' + esc(movie.genre) + '</div></article>';
}

function detail(movie) {
  const year = movie.year || String(movie.release_date || '').slice(0, 4) || '—';
  const score = movie.score && movie.score !== '—' ? '<span class="rating">★ ' + esc(movie.score) + '</span><span class="dot-sep">•</span>' : '';
  const ratings = ratingBadges(movie) || '<p class="empty-inline">لا تتوفر تقييمات إضافية لهذا الفيلم.</p>';
  const trailer = trailerEmbed(movie) || '<p class="empty-inline">لا يتوفر إعلان ترويجي لهذا الفيلم.</p>';
  return '<section class="detail-hero" style="background-image:url(\'' + esc(backdrop(movie)) + '\')"><div class="detail-content"><img class="detail-poster" loading="eager" decoding="async" src="' + esc(poster(movie, 'w342')) + '" onerror="this.style.display=\'none\'" alt="بوستر الفيلم"><div class="detail-info"><div class="eyebrow"><i></i>تفاصيل الفيلم</div><h1>' + esc(movie.title) + '</h1>' + (state.detailLoading ? '<span class="loading-label">جارٍ تجهيز التفاصيل...</span>' : '') + '<div class="hero-meta">' + score + '<span>' + esc(year) + '</span>' + (movie.runtime ? '<span class="dot-sep">•</span><span>' + esc(movie.runtime) + ' دقيقة</span>' : '') + '</div><div class="tag-list"><span class="tag">' + esc(movie.genre || movie.genres?.[0]?.name || 'فيلم') + '</span></div><p>' + esc(movie.overview || 'لا يتوفر وصف لهذا الفيلم حاليًا.') + '</p><div class="button-row"><button class="btn btn-primary" data-page="showtimes">العروض المتاحة <span>←</span></button><button class="btn btn-outline" data-fav="' + esc(movie.id) + '">♡ أضف للمفضلة</button></div></div></div></section><section class="section"><div class="section-heading"><div><h2>تقييمات الفيلم</h2></div></div>' + ratings + '</section><section class="section"><div class="section-heading"><div><h2>الإعلان الترويجي</h2></div></div>' + trailer + '</section>';
}

function showtimeDateKey(value) {
  if (value == null) return '';
  const text = String(value);
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return '';
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function showtimeDateParts(value) {
  const date = new Date(value + 'T12:00:00');
  const parts = new Intl.DateTimeFormat('ar-SA', { day: 'numeric', month: 'short', weekday: 'short' }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || '';
  return { day: get('day'), month: get('month'), weekday: get('weekday') };
}

function showtimes(movie) {
  if (state.showtimesLoading) return '<div class="page-intro"><h1>العروض المتاحة</h1><p>' + esc(movie.title) + '</p></div><div class="loading-panel">جارٍ تحميل المواعيد...</div>';
  const rows = movie.showtimes || [];
  const dates = [...new Set(rows.map((show) => showtimeDateKey(show.SHOW_DATE || show.START_TIME)).filter(Boolean))].sort();
  if (!dates.includes(state.selectedShowtimeDate)) state.selectedShowtimeDate = dates[0] || null;
  const selectedDate = state.selectedShowtimeDate;
  const dateRail = dates.length ? '<div class="showtime-date-track" role="tablist" aria-label="اختر تاريخ العرض">' + dates.map((date) => {
    const parts = showtimeDateParts(date);
    const selected = date === selectedDate;
    return '<button type="button" class="showtime-date' + (selected ? ' selected' : '') + '" role="tab" aria-selected="' + selected + '" data-showtime-date="' + date + '"><small>' + esc(parts.weekday) + '</small><strong>' + esc(parts.day) + '</strong><span>' + esc(parts.month) + '</span></button>';
  }).join('') + '</div>' : '';
  const dayRows = selectedDate ? rows.filter((show) => showtimeDateKey(show.SHOW_DATE || show.START_TIME) === selectedDate) : [];
  const hallTypeOrder = ['2D ATMOS', '3D', 'IMAX'];
  const hallTypes = [...new Set(rows.map((show) => String(show.HALL_TYPE || '').trim()).filter(Boolean))];
  hallTypes.sort((a, b) => {
    const aOrder = hallTypeOrder.indexOf(a);
    const bOrder = hallTypeOrder.indexOf(b);
    return (aOrder < 0 ? 99 : aOrder) - (bOrder < 0 ? 99 : bOrder) || a.localeCompare(b);
  });
  const selectedHallType = state.showtimeHallType || 'all';
  const selectedPriceSort = state.showtimePriceSort || 'time';
  const filters = rows.length ? '<div class="showtime-filters"><label class="showtime-filter"><span>نوع القاعة</span><select id="showtime-hall-filter" class="filter-input"><option value="all"' + (selectedHallType === 'all' ? ' selected' : '') + '>كل القاعات</option>' + hallTypes.map((type) => '<option value="' + esc(type) + '"' + (selectedHallType === type ? ' selected' : '') + '>' + esc(type) + '</option>').join('') + '</select></label><label class="showtime-filter"><span>ترتيب السعر</span><select id="showtime-price-sort" class="filter-input"><option value="time"' + (selectedPriceSort === 'time' ? ' selected' : '') + '>حسب وقت العرض</option><option value="asc"' + (selectedPriceSort === 'asc' ? ' selected' : '') + '>السعر: الأقل للأعلى</option><option value="desc"' + (selectedPriceSort === 'desc' ? ' selected' : '') + '>السعر: الأعلى للأقل</option></select></label></div>' : '';
  const filteredRows = dayRows
    .filter((show) => selectedHallType === 'all' || String(show.HALL_TYPE || '').trim() === selectedHallType)
    .sort((a, b) => {
      if (selectedPriceSort === 'asc') return Number(a.TICKET_PRICE) - Number(b.TICKET_PRICE);
      if (selectedPriceSort === 'desc') return Number(b.TICKET_PRICE) - Number(a.TICKET_PRICE);
      return new Date(a.START_TIME || a.SHOW_DATE) - new Date(b.START_TIME || b.SHOW_DATE);
    });
  const timeLabel = (value) => value ? new Intl.DateTimeFormat('ar-SA', { hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '—';
  const content = filteredRows.length
    ? filters + '<div class="showtime-table-wrap"><div class="showtime-table-head" aria-hidden="true"><span>اسم السينما</span><span>نوع القاعة ورقمها</span><span>سعر الفيلم</span><span>وقت العرض</span><span></span></div><div class="showtime-table">' + filteredRows.map((show) => {
      const price = Number(show.TICKET_PRICE);
      const priceText = Number.isFinite(price) ? price.toFixed(2) + ' ر.س' : '—';
      return '<article class="showtime-row showtime-grid"><div class="showtime-cell"><small class="showtime-cell-label">اسم السينما</small><strong>' + esc(show.CINEMA_NAME) + '</strong><span>' + esc(show.CITY || '') + '</span></div><div class="showtime-cell"><small class="showtime-cell-label">نوع القاعة ورقمها</small><strong>' + esc(show.HALL_TYPE || 'قاعة') + '</strong><span>' + esc(show.HALL_NAME || '—') + '</span></div><div class="showtime-cell showtime-cell-price"><small class="showtime-cell-label">سعر الفيلم</small><strong class="showtime-price">' + priceText + '</strong></div><div class="showtime-cell"><small class="showtime-cell-label">وقت العرض</small><strong>' + timeLabel(show.START_TIME) + '</strong></div><div class="showtime-action"><button class="btn btn-primary btn-small" type="button" data-select-showtime="' + esc(show.SHOWTIME_ID) + '">اختر المقاعد</button></div></article>';
    }).join('') + '</div></div>'
    : dayRows.length
      ? filters + '<div class="empty-state showtime-empty">ما فيه عروض تطابق الفلاتر المختارة.</div>'
      : '<div class="empty-state showtime-empty">لا توجد عروض متاحة في هذا التاريخ.</div>';
  const noShows = !rows.length ? '<div class="empty-state showtime-empty">لا توجد عروض متاحة لهذا الفيلم حاليًا.</div>' : '';
  return '<div class="showtimes-page"><div class="page-intro"><h1>العروض المتاحة</h1><p>' + esc(movie.title) + '</p></div><section class="showtime-date-picker" aria-label="تواريخ العروض">' + dateRail + '</section>' + (noShows || content) + '</div>';
}

function seatSelection() {
  const showtime = state.selectedShowtime;
  if (!showtime) return '<div class="page-intro"><h1>اختيار المقاعد</h1></div><div class="empty-state">اختر عرضًا لعرض المقاعد المتاحة.</div>';
  const seats = state.seatMap || [];
  const price = Number(showtime.TICKET_PRICE);
  const priceText = Number.isFinite(price) ? price.toFixed(2) + ' ر.س' : '—';
  if (state.seatMapLoading) return '<div class="page-intro"><h1>اختيار المقاعد</h1></div><div class="loading-panel">جارٍ تحميل المقاعد...</div>';
  if (!seats.length) return '<div class="page-intro"><h1>اختيار المقاعد</h1></div><button class="btn btn-outline btn-small" data-page="showtimes">العودة للعروض</button><div class="empty-state">لا تتوفر مقاعد لهذا العرض.</div>';
  const rows = new Map();
  for (const seat of seats) {
    const row = String(seat.ROW_LABEL || '—');
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(seat);
  }
  const rowMarkup = Array.from(rows.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([row, items]) => {
    items.sort((a, b) => Number(a.SEAT_POSITION) - Number(b.SEAT_POSITION));
    const maxPosition = Math.max(...items.map((seat, index) => Number(seat.SEAT_POSITION) || index + 1));
    const chairs = items.map((seat, index) => {
      const available = String(seat.AVAILABLE).toUpperCase() === 'Y';
      const selected = available && String(seat.SEAT_ID) === String(state.selectedSeatId);
      const position = Math.max(1, Number(seat.SEAT_POSITION) || index + 1);
      const number = seat.SEAT_NUMBER == null ? '' : String(seat.SEAT_NUMBER);
      const label = available ? 'مقعد الصف ' + row + ' رقم ' + number : 'مقعد محجوز';
      return '<button type="button" class="seat-chip ' + (available ? 'available' : 'booked') + (selected ? ' selected' : '') + '" style="grid-column:' + position + '" ' + (available ? 'data-seat-id="' + esc(seat.SEAT_ID) + '"' : 'disabled') + ' aria-pressed="' + selected + '" aria-label="' + esc(label) + '">' + (available ? esc(number) : '') + '</button>';
    }).join('');
    return '<div class="seat-row"><span class="seat-row-label">' + esc(row) + '</span><div class="seat-row-line" style="grid-template-columns:repeat(' + maxPosition + ',38px)">' + chairs + '</div><span class="seat-row-label">' + esc(row) + '</span></div>';
  }).join('');
  const chosen = seats.find((seat) => String(seat.SEAT_ID) === String(state.selectedSeatId));
  const bookingText = state.bookingSubmitting ? 'جارٍ تأكيد الحجز...' : state.currentUser?.type === 'customer' ? 'تأكيد الحجز' : 'سجّل الدخول لإتمام الحجز';
  return '<div class="page-intro"><h1>اختيار المقاعد</h1><p>' + esc(showtime.CINEMA_NAME) + ' · ' + esc(showtime.HALL_NAME) + ' · ' + new Date(showtime.START_TIME || showtime.SHOW_DATE).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) + '</p></div><button class="btn btn-outline btn-small" data-page="showtimes">العودة للعروض</button><section class="seat-map-card"><div class="seat-screen">الشاشة</div><div class="seat-map">' + rowMarkup + '</div><div class="seat-legend"><span><i class="legend-seat available"></i>متاح</span><span><i class="legend-seat booked"></i>محجوز</span><span><i class="legend-seat selected"></i>اختيارك</span></div></section><div class="seat-booking-summary"><div><small>المقعد</small><strong>' + (chosen ? esc(chosen.ROW_LABEL) + esc(chosen.SEAT_NUMBER) : 'لم يتم الاختيار') + '</strong></div><div><small>السعر</small><strong>' + priceText + '</strong></div><button class="btn btn-primary" type="button" data-confirm-booking ' + (chosen && !state.bookingSubmitting ? '' : 'disabled') + '>' + bookingText + '</button></div>';
}

function cinemas() {
  if (state.cinemasLoading) return '<div class="page-intro"><h1>السينمات</h1><p>اختر السينما الأقرب إليك.</p></div><div class="loading-panel">جارٍ تحميل السينمات...</div>';
  if (!state.cinemas.length) return '<div class="page-intro"><h1>السينمات</h1><p>اختر السينما الأقرب إليك.</p></div><div class="empty-state">لا توجد سينمات متاحة حاليًا.</div>';
  return '<div class="page-intro"><h1>السينمات</h1><p>اختر وجهتك السينمائية في جيزان.</p></div><div class="cinema-strip cinema-grid">' + state.cinemas.map((cinema) => '<article class="cinema-card"><span class="cinema-icon">⌖</span><div><strong>' + esc(cinema.CINEMA_NAME) + '</strong><small>' + esc(cinema.LOCATION || cinema.CITY) + ' · ' + Number(cinema.HALL_COUNT || 0) + ' قاعة</small></div></article>').join('') + '</div>';
}

function bookings() {
  if (!state.currentUser || state.currentUser.type !== 'customer') return '<div class="page-intro"><h1>حجوزاتي</h1><p>تابع تذاكرك القادمة.</p></div><div class="empty-state"><p>سجّل الدخول لعرض حجوزاتك.</p><button class="btn btn-primary" data-go="profile">تسجيل الدخول</button></div>';
  if (state.bookingsLoading) return '<div class="page-intro"><h1>حجوزاتي</h1></div><div class="loading-panel">جارٍ تحميل الحجوزات...</div>';
  if (!state.bookings.length) return '<div class="page-intro"><h1>حجوزاتي</h1><p>تابع تذاكرك القادمة.</p></div><div class="empty-state">ما عندك حجوزات حتى الآن.</div>';
  return '<div class="page-intro"><h1>حجوزاتي</h1><p>تذاكرك القادمة وسجل حجوزاتك.</p></div><div class="cinema-list">' + state.bookings.map((booking) => {
    const future = new Date(booking.START_TIME).getTime() > Date.now();
    return '<article class="showtime-row booking-row"><div><h3>' + esc(booking.MOVIE_NAME) + '</h3><p>' + esc(booking.CINEMA_NAME) + ' · ' + esc(booking.HALL_NAME) + ' · المقعد ' + esc(booking.ROW_LABEL) + esc(booking.SEAT_NUMBER) + '</p><small class="ticket-number">رقم التذكرة: ' + esc(booking.TICKET_NUMBER) + '</small></div><div class="showtime-when"><strong>' + new Date(booking.START_TIME).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) + '</strong><p>' + Number(booking.TICKET_PRICE).toFixed(2) + ' ر.س</p>' + (future ? '<button type="button" class="btn btn-danger btn-small" data-cancel-booking="' + esc(booking.BOOKING_ID) + '">إلغاء الحجز</button>' : '<span class="booking-past">انتهى العرض</span>') + '</div></article>';
  }).join('') + '</div>';
}

function about() {
  return '<div class="page-intro"><h1>عن مشهد</h1><p>وجهتك لاكتشاف الأفلام والسينمات والعروض القريبة منك.</p></div><div class="stat-card"><h3>كل تجربة سينمائية في مكان واحد</h3><p>تصفح الأفلام، قارن مواعيد العروض، واختر السينما التي تناسبك.</p></div>';
}

function profile() {
  const user = state.currentUser;
  if (user) return '<div class="page-intro"><h1>حسابي</h1><p>معلومات حسابك.</p></div><section class="auth-card"><div class="auth-heading"><span class="auth-kicker">أهلًا بك</span><h2>' + esc(user.firstName + ' ' + (user.lastName || '')) + '</h2></div><p>' + (user.type === 'employee' ? esc(user.cinemaName) + ' · موظف' : 'مستخدم') + '</p><p>' + esc(user.phone) + '</p><button class="btn btn-outline" data-logout>تسجيل الخروج</button></section>';
  const employee = state.loginType === 'employee';
  return '<div class="page-intro"><h1>تسجيل الدخول</h1><p>اختر نوع الحساب للمتابعة إلى مشهد.</p></div><div class="auth-card"><div class="auth-heading"><span class="auth-kicker">أهلًا بك في</span><h2>مشهد<span class="brand-dot">.</span></h2></div><div class="auth-tabs" role="tablist" aria-label="نوع الحساب"><button type="button" class="auth-tab ' + (employee ? '' : 'active') + '" role="tab" aria-selected="' + !employee + '" data-login-type="customer"><span>♙</span>مستخدم</button><button type="button" class="auth-tab ' + (employee ? 'active' : '') + '" role="tab" aria-selected="' + employee + '" data-login-type="employee"><span>▣</span>موظف</button></div><form id="login-form-v2" novalidate>' + (employee ? '<label for="cinema-id">رقم السينما</label><input id="cinema-id" name="cinemaId" type="number" min="1" max="5" inputmode="numeric" placeholder="أدخل رقم السينما" required>' : '') + '<label for="login-phone">رقم الجوال</label><input id="login-phone" name="phone" type="tel" inputmode="numeric" pattern="05[0-9]{8}" maxlength="10" autocomplete="tel" placeholder="05xxxxxxxx" required><label for="login-password">كلمة السر</label><input id="login-password" name="password" type="password" autocomplete="current-password" placeholder="أدخل أي كلمة سر" required><button class="btn btn-primary" type="submit">تسجيل الدخول <span>←</span></button></form></div>';
}

function admin() {
  const dashboard = state.dashboard;
  if (!dashboard) return '<div class="page-intro"><h1>لوحة الموظف</h1><p>نظرة عامة على ' + esc(state.currentUser?.cinemaName || 'سينماك') + '.</p></div><div class="loading-panel">جارٍ تحميل بيانات السينما...</div>';
  const stats = dashboard.stats || {};
  const cards = [['القاعات', stats.HALL_COUNT], ['الموظفون', stats.EMPLOYEE_COUNT], ['الأفلام المعروضة', stats.MOVIE_COUNT], ['العروض القادمة', stats.SHOWTIME_COUNT], ['الحجوزات', stats.BOOKING_COUNT]];
  const list = (dashboard.movies || []).map((movie) => '<article class="showtime-row"><div><h3>' + esc(movie.MOVIE_NAME) + '</h3><p>' + Number(movie.SHOWTIME_COUNT) + ' عرض قادم في هذه السينما</p><small class="ticket-number">فترة العروض: ' + new Date(movie.START_DATE).toLocaleDateString('ar-SA-u-ca-gregory') + ' — ' + new Date(movie.END_DATE).toLocaleDateString('ar-SA-u-ca-gregory') + '</small></div></article>').join('');
  return '<div class="page-intro"><h1>لوحة الموظف</h1><p>' + esc(dashboard.employee.CINEMA_NAME) + ' · ' + esc(dashboard.employee.CITY) + '</p></div><div class="employee-actions"><button class="btn btn-primary" data-page="employee-add-movie">＋ إضافة فيلم وعرض</button></div><div class="stats-grid">' + cards.map((item) => '<div class="stat-card"><small>' + item[0] + '</small><strong>' + Number(item[1] || 0).toLocaleString('ar-SA') + '</strong></div>').join('') + '</div><section class="section"><div class="section-heading"><div><h2>أفلام السينما</h2><p>العروض المجدولة في موقعك.</p></div></div><div class="cinema-list">' + (list || '<div class="empty-state">لا توجد أفلام مجدولة.</div>') + '</div></section>';
}

function localTodayString() {
  const today = new Date();
  return today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
}

function employeeAddMovie() {
  if (state.currentUser?.type !== 'employee') return '<div class="page-intro"><h1>إضافة فيلم وعرض</h1></div><div class="empty-state"><p>سجّل الدخول بحساب موظف للمتابعة.</p><button class="btn btn-primary" data-go="profile">تسجيل الدخول</button></div>';
  if (state.employeeOptionsLoading) return '<div class="page-intro"><h1>إضافة فيلم وعرض</h1></div><div class="loading-panel">جارٍ تحميل القاعات والأفلام...</div>';
  const options = state.employeeOptions || { halls: [], movies: [] };
  if (!options.halls.length) return '<div class="page-intro"><h1>إضافة فيلم وعرض</h1></div><div class="empty-state">' + esc(state.employeeOptionsError || 'لم يتم العثور على قاعات لهذه السينما.') + '</div>';
  const movieOptions = options.movies.map((movie) => '<option value="' + esc(movie.MOVIE_ID) + '">' + esc(movie.MOVIE_NAME) + '</option>').join('');
  const hallOptions = options.halls.map((hall) => '<option value="' + esc(hall.HALL_ID) + '">' + esc(hall.HALL_NAME) + ' · ' + esc(hall.HALL_TYPE || 'قاعة') + '</option>').join('');
  const today = localTodayString();
  return '<div class="page-intro"><h1>إضافة فيلم وعروض</h1><p>حدد فيلمًا وقاعة وفترة عرض؛ سينشئ النظام عرضًا يوميًا في الوقت والسعر المحددين.</p></div><form id="employee-showtime-form" class="employee-form"><label class="form-field"><span>الفيلم</span><select id="employee-movie-choice" name="movieChoice" class="filter-input" required><option value="">اختر فيلمًا</option><option value="new">＋ إضافة فيلم جديد</option>' + movieOptions + '</select></label><section id="new-movie-fields" class="new-movie-fields" hidden><h2>بيانات الفيلم الجديد</h2><label class="form-field"><span>اسم الفيلم</span><input name="movieName" class="filter-input" maxlength="100" placeholder="اكتب اسم الفيلم"></label><label class="form-field"><span>التصنيف</span><input name="movieGenre" class="filter-input" maxlength="30" placeholder="مثال: دراما أو أكشن"></label><label class="form-field"><span>مدة الفيلم بالدقائق</span><input name="movieDuration" class="filter-input" type="number" min="30" max="360" step="1" value="120"></label><label class="form-field"><span>تاريخ الإصدار (اختياري)</span><input name="movieReleaseDate" class="filter-input" type="date"></label><label class="form-field"><span>لغة الفيلم</span><select name="movieLanguage" class="filter-input"><option value="en">English</option><option value="ar">العربية</option><option value="ja">日本語</option></select></label></section><div class="employee-form-grid"><label class="form-field"><span>القاعة</span><select name="hallId" class="filter-input" required><option value="">اختر قاعة</option>' + hallOptions + '</select></label><label class="form-field"><span>تاريخ بداية العرض</span><input name="startDate" class="filter-input" type="date" min="' + today + '" required></label><label class="form-field"><span>تاريخ نهاية العرض</span><input name="endDate" class="filter-input" type="date" min="' + today + '" required></label><label class="form-field"><span>وقت العرض اليومي</span><input name="startTime" class="filter-input" type="time" min="00:00" max="23:45" step="900" required></label><label class="form-field"><span>سعر التذكرة (ر.س)</span><input name="ticketPrice" class="filter-input" type="number" min="0.01" max="9999.99" step="0.01" value="40" required></label></div><button class="btn btn-primary employee-submit" type="submit">حفظ الفيلم والعروض</button></form>';
}

function settings() {
  return '<div class="page-intro"><h1>الإعدادات</h1><p>غيّر لغة بيانات الأفلام من الزر أعلى الصفحة.</p></div>';
}

function syncLanguageButtonLabel() {
  const button = document.querySelector('#tmdb-language-toggle');
  if (button) button.setAttribute('aria-label', 'تغيير لغة بيانات الأفلام');
}

async function loadCinemas() {
  state.cinemasLoading = true;
  try {
    const result = await api('/cinemas');
    state.cinemas = result.items || [];
  } catch {
    state.cinemas = [];
  } finally {
    state.cinemasLoading = false;
    if (['home', 'cinemas'].includes(state.page)) render();
  }
}

async function loadBookings() {
  if (!state.currentUser || state.currentUser.type !== 'customer') return;
  state.bookingsLoading = true;
  if (state.page === 'bookings') render();
  try {
    const result = await api('/bookings?customerId=' + encodeURIComponent(state.currentUser.customerId) + '&phone=' + encodeURIComponent(state.currentUser.phone));
    state.bookings = result.items || [];
  } catch {
    state.bookings = [];
  } finally {
    state.bookingsLoading = false;
    if (state.page === 'bookings') render();
  }
}

async function loadEmployeeDashboard() {
  if (!state.currentUser || state.currentUser.type !== 'employee') return;
  state.dashboard = null;
  state.dashboardLoading = true;
  if (state.page === 'admin') render();
  try {
    const query = '?employeeId=' + encodeURIComponent(state.currentUser.employeeId) + '&cinemaId=' + encodeURIComponent(state.currentUser.cinemaId);
    state.dashboard = await api('/employee/dashboard' + query);
  } catch {
    state.dashboard = { employee: state.currentUser, stats: {}, movies: [] };
    showNotice('تعذر تحميل بيانات السينما الآن.', true);
  } finally {
    state.dashboardLoading = false;
    if (state.page === 'admin') render();
  }
}

async function loadEmployeeOptions() {
  if (!state.currentUser || state.currentUser.type !== 'employee' || state.employeeOptionsLoading) return;
  state.employeeOptionsLoading = true;
  state.employeeOptionsError = null;
  render();
  try {
    const query = '?employeeId=' + encodeURIComponent(state.currentUser.employeeId) + '&cinemaId=' + encodeURIComponent(state.currentUser.cinemaId);
    state.employeeOptions = await api('/employee/options' + query);
  } catch (error) {
    state.employeeOptionsError = error.data?.error || 'تعذر تحميل خيارات الإضافة.';
    state.employeeOptions = { halls: [], movies: [] };
  } finally {
    state.employeeOptionsLoading = false;
    if (state.page === 'employee-add-movie') render();
  }
}

async function submitBooking() {
  if (state.currentUser?.type !== 'customer' || !state.selectedShowtime || !state.selectedSeatId) return;
  const showtime = state.selectedShowtime;
  const seatId = state.selectedSeatId;
  state.bookingSubmitting = true;
  render();
  try {
    const result = await api('/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId: state.currentUser.customerId, phone: state.currentUser.phone, showtimeId: showtime.SHOWTIME_ID, seatId }),
    });
    state.bookingSubmitting = false;
    state.pendingBooking = false;
    state.selectedSeatId = null;
    state.bookings = [];
    state.page = 'bookings';
    render();
    loadBookings();
    showNotice('تم الحجز بنجاح. رقم التذكرة ' + result.booking.ticketNumber + '.');
  } catch (error) {
    state.bookingSubmitting = false;
    render();
    showNotice(error.data?.error || 'تعذر إتمام الحجز الآن.', true);
    if (error.status === 409 && state.page === 'seats') openSeatMap(showtime.SHOWTIME_ID);
  }
}

async function cancelBooking(bookingId) {
  if (state.currentUser?.type !== 'customer') return;
  if (!window.confirm('هل تريد إلغاء هذا الحجز؟')) return;
  try {
    await api('/bookings/' + encodeURIComponent(bookingId) + '/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId: state.currentUser.customerId, phone: state.currentUser.phone }),
    });
    state.bookings = state.bookings.filter((booking) => String(booking.BOOKING_ID) !== String(bookingId));
    render();
    showNotice('تم إلغاء الحجز وإتاحة المقعد للآخرين.');
  } catch (error) {
    showNotice(error.data?.error || 'تعذر إلغاء الحجز الآن.', true);
    loadBookings();
  }
}

function startBooking() {
  if (!state.selectedShowtime || !state.selectedSeatId) return;
  if (state.currentUser?.type === 'customer') return submitBooking();
  if (state.currentUser?.type === 'employee') {
    showNotice('الحجز متاح لحساب العميل. سجّل الخروج ثم ادخل كمستخدم.', true);
    return;
  }
  state.pendingBooking = true;
  state.loginType = 'customer';
  go('profile');
  showNotice('سجّل الدخول كمستخدم لإتمام حجزك.');
}

async function submitEmployeeShowtime(form) {
  if (!form.reportValidity() || state.currentUser?.type !== 'employee') return;
  const data = new FormData(form);
  const choice = String(data.get('movieChoice') || '');
  const body = {
    employeeId: state.currentUser.employeeId,
    cinemaId: state.currentUser.cinemaId,
    phone: state.currentUser.phone,
    hallId: data.get('hallId'),
    startDate: data.get('startDate'),
    endDate: data.get('endDate'),
    startTime: data.get('startTime'),
    ticketPrice: data.get('ticketPrice'),
  };
  if (choice === 'new') {
    body.newMovie = {
      name: data.get('movieName'),
      genre: data.get('movieGenre'),
      duration: data.get('movieDuration'),
      releaseDate: data.get('movieReleaseDate') || null,
      language: data.get('movieLanguage'),
    };
  } else body.movieId = choice;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'جارٍ حفظ العرض...';
  try {
    const result = await api('/employee/showtimes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    state.employeeOptions = null;
    state.dashboard = null;
    go('admin');
    loadEmployeeDashboard();
    showNotice('تمت إضافة ' + result.showtime.movieName + ' بعدد ' + result.showtime.count + ' عرض من ' + result.showtime.startDate + ' إلى ' + result.showtime.endDate + '.');
    loadTrending();
  } catch (error) {
    showNotice(error.data?.error || 'تعذر حفظ العرض، تحقق من القاعة والوقت.', true);
    button.disabled = false;
    button.textContent = 'حفظ العرض';
  }
}

async function openMovie(movie) {
  const requestId = ++movieOpenRequest;
  try {
    const details = await queueMovieDetails(movie, true);
    if (requestId !== movieOpenRequest) return;
    state.selected = details;
    state.detailLoading = false;
    go('detail');
  } catch {
    if (requestId !== movieOpenRequest) return;
    state.selected = { ...movie };
    state.detailLoading = false;
    go('detail');
    showNotice('تعذر تحميل بعض بيانات الفيلم الآن.', true);
  }
}

async function openShowtimes() {
  if (!state.selected?.movieId) {
    state.selected.showtimes = [];
    state.selectedShowtimeDate = null;
    state.showtimeHallType = 'all';
    state.showtimePriceSort = 'time';
    state.showtimesLoading = false;
    go('showtimes');
    return;
  }
  state.selected.showtimes = [];
  state.selectedShowtimeDate = null;
  state.showtimeHallType = 'all';
  state.showtimePriceSort = 'time';
  state.showtimesVisible = 40;
  state.showtimesLoading = true;
  go('showtimes');
  try {
    const result = await api('/showtimes?movieId=' + encodeURIComponent(state.selected.movieId));
    state.selected.showtimes = result.items || [];
    state.selectedShowtimeDate = [...new Set(state.selected.showtimes.map((show) => showtimeDateKey(show.SHOW_DATE || show.START_TIME)).filter(Boolean))].sort()[0] || null;
  } catch {
    state.selected.showtimes = [];
    showNotice('تعذر تحميل مواعيد الفيلم، حاول مرة أخرى.', true);
  } finally {
    state.showtimesLoading = false;
    if (state.page === 'showtimes') render();
  }
}

async function openSeatMap(showtimeId) {
  const showtime = state.selected?.showtimes?.find((row) => String(row.SHOWTIME_ID) === String(showtimeId));
  if (!showtime) return;
  state.selectedShowtime = showtime;
  state.seatMap = [];
  state.selectedSeatId = null;
  state.seatMapLoading = true;
  go('seats');
  try {
    const result = await api('/showtimes/' + encodeURIComponent(showtimeId) + '/seats');
    state.seatMap = result.items || [];
  } catch {
    showNotice('تعذر تحميل المقاعد لهذا العرض.', true);
  } finally {
    state.seatMapLoading = false;
    if (state.page === 'seats') render();
  }
}

function openPage(page) {
  if (page === 'employee-add-movie' && state.currentUser?.type === 'employee') {
    go(page);
    loadEmployeeOptions();
    return;
  }
  if (page === 'showtimes') return openShowtimes();
  if (page === 'cinemas') {
    go('cinemas');
    if (!state.cinemas.length) loadCinemas();
    return;
  }
  if (page === 'bookings' && state.currentUser?.type === 'customer') {
    go('bookings');
    loadBookings();
    return;
  }
  if (page === 'admin' && state.currentUser?.type === 'employee') {
    go('admin');
    loadEmployeeDashboard();
    return;
  }
  go(page);
}

function toggleFavorite(id) {
  id = String(id);
  state.favorites = state.favorites.includes(id) ? state.favorites.filter((item) => item !== id) : [...state.favorites, id];
  localStorage.setItem('mashhad-favs', JSON.stringify(state.favorites));
  if (state.page === 'favorites') return render();
  document.querySelectorAll('[data-fav]').forEach((button) => {
    if (button.dataset.fav !== id) return;
    const saved = state.favorites.includes(id);
    if (button.classList.contains('fav-button')) {
      button.classList.toggle('saved', saved);
      button.textContent = saved ? '♥' : '♡';
    } else {
      button.textContent = saved ? '♥ أضيفت إلى قائمتي' : '♡ أضف إلى قائمتي';
    }
  });
}

async function searchTmdb(query) {
  state.query = String(query || '').trim();
  state.page = 'discover';
  if (!state.movies.length || catalogLanguage !== state.tmdbLanguage) await loadTrending();
  else render();
}

function logout() {
  sessionStorage.removeItem('mashhad-user');
  state.currentUser = null;
  state.dashboard = null;
  state.bookings = [];
  state.pendingBooking = false;
  state.page = 'home';
  render();
  showNotice('تم تسجيل الخروج.');
}

async function submitLogin(form) {
  if (!form.reportValidity()) return;
  const body = {
    type: state.loginType,
    phone: form.elements.phone.value.trim(),
    cinemaId: form.elements.cinemaId?.value || undefined,
  };
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'جارٍ تسجيل الدخول...';
  try {
    const result = await api('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    state.currentUser = result.user;
    sessionStorage.setItem('mashhad-user', JSON.stringify(result.user));
    if (result.user.type === 'employee') {
      state.dashboard = null;
      go('admin');
      loadEmployeeDashboard();
    } else {
      state.bookings = [];
      if (state.pendingBooking && state.selectedShowtime && state.selectedSeatId) {
        go('seats');
        submitBooking();
      } else {
        go('bookings');
        loadBookings();
      }
    }
    showNotice('أهلًا ' + result.user.firstName + '، تم تسجيل الدخول.');
  } catch (error) {
    showNotice(error.data?.error || 'تعذر تسجيل الدخول، تحقق من البيانات.', true);
    button.disabled = false;
    button.innerHTML = 'تسجيل الدخول <span>←</span>';
  }
}

document.addEventListener('click', (event) => {
  const showtimeDate = event.target.closest('[data-showtime-date]');
  const showtime = event.target.closest('[data-select-showtime]');
  const confirmBooking = event.target.closest('[data-confirm-booking]');
  const cancelButton = event.target.closest('[data-cancel-booking]');
  const seat = event.target.closest('[data-seat-id]');
  const more = event.target.closest('[data-showtimes-more]');
  const favorite = event.target.closest('[data-fav]');
  const loginTab = event.target.closest('[data-login-type]');
  const pageLink = event.target.closest('[data-page]');
  const genre = event.target.closest('[data-genre]');
  const movie = event.target.closest('[data-movie]');
  const profileLink = event.target.closest('[data-go]');
  const logoutButton = event.target.closest('[data-logout]');
  const mobileMenu = event.target.closest('#mobile-menu');
  const brand = event.target.closest('.brand');
  if (!(showtimeDate || showtime || confirmBooking || cancelButton || seat || more || favorite || loginTab || pageLink || genre || movie || profileLink || logoutButton || mobileMenu || brand)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (showtimeDate) {
    state.selectedShowtimeDate = showtimeDate.dataset.showtimeDate;
    return render();
  }
  if (showtime) return openSeatMap(showtime.dataset.selectShowtime);
  if (confirmBooking) return startBooking();
  if (cancelButton) return cancelBooking(cancelButton.dataset.cancelBooking);
  if (seat) {
    const selected = state.seatMap.find((row) => String(row.SEAT_ID) === seat.dataset.seatId && String(row.AVAILABLE).toUpperCase() === 'Y');
    if (selected) {
      state.selectedSeatId = String(selected.SEAT_ID) === String(state.selectedSeatId) ? null : selected.SEAT_ID;
      render();
    }
    return;
  }
  if (more) {
    state.showtimesVisible += 40;
    render();
    return;
  }
  if (favorite) return toggleFavorite(favorite.dataset.fav);
  if (loginTab) {
    state.loginType = loginTab.dataset.loginType;
    render();
    return;
  }
  if (pageLink) return openPage(pageLink.dataset.page);
  if (genre) {
    state.genre = genre.dataset.genre;
    return go('discover');
  }
  if (movie) {
    const selected = state.movies.find((item) => String(item.id) === String(movie.dataset.movie));
    if (selected) return openMovie(selected);
  }
  if (profileLink) return go(profileLink.dataset.go);
  if (logoutButton) return logout();
  if (mobileMenu) return document.querySelector('.sidebar').classList.toggle('open');
  if (brand) return go('home');
}, true);

document.querySelector('#tmdb-language-toggle')?.addEventListener('click', (event) => {
  event.preventDefault();
  event.stopPropagation();
  void toggleTmdbLanguage();
});

function prefetchMovieFromTarget(event) {
  const card = event.target.closest('[data-movie]');
  if (!card) return;
  const movie = state.movies.find((item) => String(item.id) === card.dataset.movie);
  if (movie) queueMovieDetails(movie).catch(() => {});
}

document.addEventListener('pointerover', prefetchMovieFromTarget, { capture: true, passive: true });
document.addEventListener('focusin', prefetchMovieFromTarget, true);

document.addEventListener('submit', (event) => {
  if (event.target.id === 'login-form-v2') {
    event.preventDefault();
    event.stopImmediatePropagation();
    submitLogin(event.target);
    return;
  }
  if (event.target.id === 'employee-showtime-form') {
    event.preventDefault();
    event.stopImmediatePropagation();
    submitEmployeeShowtime(event.target);
  }
}, true);

let pageSearchTimer;
document.addEventListener('input', (event) => {
  if (event.target.id !== 'page-search') return;
  event.stopImmediatePropagation();
  state.query = event.target.value;
  const position = event.target.selectionStart;
  clearTimeout(pageSearchTimer);
  pageSearchTimer = setTimeout(() => {
    render();
    const input = document.querySelector('#page-search');
    if (input) {
      input.focus();
      input.setSelectionRange(position, position);
    }
  }, 140);
}, true);

document.addEventListener('change', (event) => {
  if (event.target.id === 'employee-movie-choice') {
    event.stopImmediatePropagation();
    const fields = document.querySelector('#new-movie-fields');
    const isNew = event.target.value === 'new';
    if (fields) {
      fields.hidden = !isNew;
      fields.querySelector('[name="movieName"]').required = isNew;
      fields.querySelector('[name="movieDuration"]').required = isNew;
    }
    return;
  }
  if (event.target.name === 'startDate' || event.target.name === 'endDate') {
    const form = event.target.form;
    const start = form?.elements.startDate;
    const end = form?.elements.endDate;
    if (start && end) {
      end.min = start.value || localTodayString();
      if (start.value && end.value && end.value < start.value) end.value = start.value;
      start.max = end.value || '';
    }
    return;
  }
  if (event.target.id === 'showtime-hall-filter') {
    event.stopImmediatePropagation();
    state.showtimeHallType = event.target.value;
    return render();
  }
  if (event.target.id === 'showtime-price-sort') {
    event.stopImmediatePropagation();
    state.showtimePriceSort = event.target.value;
    return render();
  }
  if (event.target.id === 'genre-filter') {
    event.stopImmediatePropagation();
    state.genre = event.target.value;
    return render();
  }
  if (event.target.id === 'sort-filter') {
    event.stopImmediatePropagation();
    if (event.target.value === 'rating') state.movies.sort((a, b) => Number(b.score) - Number(a.score));
    else if (event.target.value === 'newest') state.movies.sort((a, b) => Number(b.year) - Number(a.year));
    render();
  }
}, true);

loadCinemas();
if (state.currentUser?.type === 'customer') loadBookings();
if (state.currentUser?.type === 'employee') loadEmployeeDashboard();
render();
loadTrending();
