(function () {
  'use strict';
  const catalog = window.PORTAL_CATALOG;
  const main = document.getElementById('main');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number = value => value === null || value === undefined || value === '' ? null : Number(value);
  const format = value => { const n = number(value); return n === null || !Number.isFinite(n) ? '—' : n === 0 ? '0' : Math.abs(n) < .001 || Math.abs(n) >= 10000 ? n.toExponential(3) : Number(n.toPrecision(6)).toString(); };
  const count = value => Number(value).toLocaleString('en-US');
  const names = {Both:'Both sexes', Female:'Female', Male:'Male'};
  const codes = {Prevalence:'ASPR', Incidence:'ASIR', DALYs:'ASDR'};
  const measures = ['Prevalence', 'Incidence', 'DALYs'];
  const sexes = ['Both', 'Female', 'Male'];
  const cache = new Map();
  const loading = new Map();
  const headers = [['variant_key','Variant'],['rsID','rsID'],['sex','Sex'],['measure','Outcome'],['beta_caf','βCAF'],['se_caf','SE'],['ci_lower_caf','95% CI'],['p_value','P value'],['is_lead','Lead SNP']];
  const exportFields = ['disease','analysis_id','sex','measure','genome_build','variant_key','rsID','chromosome','position','REF','ALT','beta_caf','se_caf','ci_lower_caf','ci_upper_caf','p_value','is_lead'];
  const numeric = new Set(['position','chromosome','beta_caf','se_caf','ci_lower_caf','ci_upper_caf','p_value']);
  let current = catalog.diseases[0], revision = 0, page = 1, pageSize = 25, matched = [], sortKey = 'p_value', sortDirection = 1, toastTimer;
  const url = (path, values = {}) => '#/' + path + '?' + new URLSearchParams(Object.entries({disease:current.id, ...values}).filter(([,v]) => v !== '' && v !== undefined && v !== null));
  const diseaseSelect = () => '<select id="disease-select" aria-label="Disease">' + catalog.diseases.map(d => '<option value="' + escape(d.id) + '" ' + (d.id === current.id ? 'selected' : '') + '>' + escape(d.name) + '</option>').join('') + '</select>';
  const showToast = text => { const el = document.getElementById('toast'); el.textContent = text; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2500); };
  function loadAnalysis(analysis, disease) {
    if (cache.has(analysis.id)) return Promise.resolve(cache.get(analysis.id));
    if (loading.has(analysis.id)) return loading.get(analysis.id);
    const task = new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = analysis.data;
      script.onload = () => {
        const packet = window.PORTAL_DATA[analysis.id];
        if (!packet) { loading.delete(analysis.id); reject(new Error('Unable to read this analysis.')); return; }
        const rows = packet.rows.map(values => ({...Object.fromEntries(packet.columns.map((key,i) => [key,values[i]])), analysis_id:analysis.id, disease:disease.name, sex:analysis.sex, measure:analysis.measure, genome_build:disease.build}));
        cache.set(analysis.id, rows); delete window.PORTAL_DATA[analysis.id]; loading.delete(analysis.id); resolve(rows);
      };
      script.onerror = () => { loading.delete(analysis.id); script.remove(); reject(new Error('Unable to load the results. Please try again.')); };
      document.head.appendChild(script);
    });
    loading.set(analysis.id, task); return task;
  }
  function exportRows(rows, extension = 'tsv') {
    const sep = extension === 'csv' ? ',' : '\t';
    const cell = value => { let text = value === null || value === undefined ? '' : String(value); if (/^[=+@]/.test(text) || /^-\D/.test(text)) text = "'" + text; return /["\r\n\t,]/.test(text) ? '"' + text.replace(/"/g,'""') + '"' : text; };
    const text = exportFields.join(sep) + '\r\n' + rows.map(row => exportFields.map(key => cell(row[key])).join(sep)).join('\r\n') + '\r\n';
    const link = document.createElement('a'), objectURL = URL.createObjectURL(new Blob(['\ufeff',text], {type:extension === 'csv' ? 'text/csv;charset=utf-8' : 'text/tab-separated-values;charset=utf-8'}));
    link.href = objectURL; link.download = current.id + '_associations.' + extension; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(objectURL),1000); showToast(count(rows.length) + ' associations exported');
  }
  function home() {
    main.innerHTML = '<section class="section"><div class="page-heading"><div><div class="eyebrow">NeuroPsychAtlas</div><h1>Explore bQTL associations</h1><p>P &lt; 10⁻⁵</p></div><div class="field"><label for="disease-select">Disease</label>' + diseaseSelect() + '</div></div><div class="stat-strip"><div><strong>' + count(current.association_count) + '</strong><span>Associations</span></div><div><strong>' + count(current.unique_variant_count) + '</strong><span>Variants</span></div><div><strong>' + count(current.lead_association_count) + '</strong><span>Lead associations</span></div><div><strong>' + current.analyses.length + '</strong><span>Outcome × sex groups</span></div></div><div class="section-heading"><h2>' + escape(current.name) + '</h2><a href="' + url('results') + '">Explore results</a></div><div class="measure-grid">' + measures.map(measure => '<a class="measure-card" href="' + url('results',{measure,sex:'all'}) + '"><span class="code">' + codes[measure] + '</span><h3>' + measure + '</h3><div class="card-bottom"><span>' + count(current.analyses.filter(a => a.measure === measure).reduce((sum,a) => sum+a.row_count,0)) + ' associations</span></div></a>').join('') + '</div></section><section class="section"><div class="section-heading"><h2>Browse by analysis</h2><a href="' + url('downloads') + '">Downloads</a></div><div class="table-box"><div class="table-scroll"><table><thead><tr><th>Outcome</th><th>Sex</th><th>Associations</th><th>Lead SNPs</th><th></th></tr></thead><tbody>' + current.analyses.map(a => '<tr><td>' + escape(a.measure) + '</td><td>' + names[a.sex] + '</td><td>' + count(a.row_count) + '</td><td>' + count(a.lead_count) + '</td><td><a href="' + url('results',{measure:a.measure,sex:a.sex}) + '">View</a></td></tr>').join('') + '</tbody></table></div></div></section>';
    document.getElementById('disease-select').onchange = event => location.hash = url('home',{disease:event.target.value});
  }
  function downloads() {
    main.innerHTML = '<div class="page-heading"><div><h1>Downloads</h1><p>Association results · P &lt; 10⁻⁵</p></div><div class="field"><label for="disease-select">Disease</label>' + diseaseSelect() + '</div></div><div class="panel">' + current.analyses.map(a => '<div class="download-row"><div><h3>' + escape(a.measure) + ' · ' + names[a.sex] + '</h3><p>' + count(a.row_count) + ' associations</p></div><a class="button" href="' + escape(a.download) + '" download>TSV.gz</a></div>').join('') + '</div>';
    document.getElementById('disease-select').onchange = event => location.hash = url('downloads',{disease:event.target.value});
  }
  async function results(query, token) {
    const measure = measures.includes(query.get('measure')) || query.get('measure') === 'all' ? query.get('measure') : 'Prevalence';
    const sex = sexes.includes(query.get('sex')) || query.get('sex') === 'all' ? query.get('sex') : 'Both';
    const selected = current.analyses.filter(a => (measure === 'all' || a.measure === measure) && (sex === 'all' || a.sex === sex));
    const opts = (values, selectedValue, label) => values.map(value => '<option value="' + value + '" ' + (value === selectedValue ? 'selected' : '') + '>' + escape(label(value)) + '</option>').join('');
    main.innerHTML = '<div class="page-heading"><div><h1>Results</h1><p>Associations with P &lt; 10⁻⁵ · ' + escape(current.build) + '</p></div></div><section class="query-controls"><div class="field"><label for="disease-select">Disease</label>' + diseaseSelect() + '</div><div class="field"><label for="measure-select">Outcome</label><select id="measure-select">' + opts([...measures,'all'],measure,v => v === 'all' ? 'All outcomes' : v + ' (' + codes[v] + ')') + '</select></div><div class="field"><label for="sex-select">Sex</label><select id="sex-select">' + opts([...sexes,'all'],sex,v => names[v] || 'All sex strata') + '</select></div><a class="button" href="' + url('downloads') + '">Downloads</a></section><form id="filters" class="filters"><div class="filter-grid"><div class="field"><label for="q">Variant, rsID or region</label><input id="q" value="' + escape(query.get('q') || '') + '" placeholder="rs13278884; chr8:20000000-21000000"></div><div class="field"><label for="chr">Chromosome</label><select id="chr"><option value="">All</option>' + opts(Array.from({length:22},(_,i) => String(i+1)),query.get('chr') || '',v => v) + '</select></div><div class="field"><label for="start">Start / bp</label><input id="start" inputmode="numeric" value="' + escape(query.get('start') || '') + '" placeholder="Optional"></div><div class="field"><label for="end">End / bp</label><input id="end" inputmode="numeric" value="' + escape(query.get('end') || '') + '" placeholder="Optional"></div><div class="field"><label for="p">P-value threshold (P &lt;)</label><input id="p" value="' + escape(query.get('p') || '1e-5') + '"></div></div><div class="filter-secondary"><div class="field"><label for="snp-set">SNP set</label><select id="snp-set"><option value="all">All SNPs</option><option value="lead">Lead SNPs</option><option value="nonlead">Non-lead SNPs</option></select></div><button id="search" class="primary" type="submit" disabled>Search results</button><button type="button" id="reset">Reset</button></div><div id="filter-error" class="error" role="alert"></div></form><div class="results-meta"><div><h2 id="result-count">Loading…</h2><span id="result-subtitle" class="small muted"></span></div><div class="actions"><button id="export-tsv" disabled>Export TSV</button><button id="export-csv" disabled>Export CSV</button></div></div><div class="table-box"><div id="results-body" class="table-scroll"><div class="loading" role="status">Loading associations…</div></div><div id="pagination" class="pagination"></div></div>';
    const navigate = () => { location.hash = url('results',{disease:document.getElementById('disease-select').value,measure:document.getElementById('measure-select').value,sex:document.getElementById('sex-select').value}); };
    ['disease-select','measure-select','sex-select'].forEach(id => document.getElementById(id).onchange = navigate);
    document.getElementById('snp-set').value = ['lead','nonlead'].includes(query.get('lead')) ? query.get('lead') : 'all';
    const disease = current;
    const rows = (await Promise.all(selected.map(a => loadAnalysis(a,disease)))).flat();
    if (token !== revision) return;
    const apply = () => {
      try {
        const get = id => document.getElementById(id).value.trim();
        const q = get('q').toLowerCase(), chr = get('chr'), start = number(get('start')), end = number(get('end')), p = number(get('p')), lead = get('snp-set');
        if (!Number.isFinite(p) || p <= 0 || p > 1e-5) throw new Error('Choose a P-value threshold greater than 0 and at most 1e-5.');
        if (start !== null && (!Number.isInteger(start) || start < 1) || end !== null && (!Number.isInteger(end) || end < 1)) throw new Error('Coordinates must be positive integers.');
        if ((start !== null || end !== null) && !chr) throw new Error('Select a chromosome for the coordinate range.');
        if (start !== null && end !== null && start > end) throw new Error('The start coordinate must be at most the end coordinate.');
        const terms = q.split(/[;；,，\s]+/).filter(Boolean);
        const matchTerm = (row,term) => { const region = /^(?:chr)?(\d+):(\d+)-(\d+)$/.exec(term); if (region) return String(row.chromosome) === region[1] && row.position >= +region[2] && row.position <= +region[3]; return /^rs\d+$/.test(term) ? String(row.rsID).toLowerCase() === term : String(row.variant_key).toLowerCase().replace(/^chr/,'') === term.replace(/^chr/,''); };
        matched = rows.filter(row => row.p_value < p && (!chr || String(row.chromosome) === chr) && (start === null || row.position >= start) && (end === null || row.position <= end) && (lead === 'all' || (lead === 'lead' ? row.is_lead : !row.is_lead)) && (!terms.length || terms.some(term => matchTerm(row,term))));
        page = 1; document.getElementById('filter-error').textContent = ''; document.getElementById('export-tsv').disabled = false; document.getElementById('export-csv').disabled = false;
        history.replaceState(null,'',url('results',{measure,sex,q,chr,start,end,p:get('p'),lead}));
        document.getElementById('result-subtitle').textContent = count(rows.length) + ' available associations · ' + selected.length + (selected.length === 1 ? ' analysis group' : ' analysis groups'); drawTable();
      } catch (error) { document.getElementById('filter-error').textContent = error.message; document.getElementById('export-tsv').disabled = true; document.getElementById('export-csv').disabled = true; }
    };
    document.getElementById('search').disabled = false;
    document.getElementById('filters').onsubmit = event => { event.preventDefault(); apply(); };
    document.getElementById('reset').onclick = () => { location.hash = url('results',{measure,sex}); };
    document.getElementById('export-tsv').onclick = () => exportRows(matched,'tsv');
    document.getElementById('export-csv').onclick = () => exportRows(matched,'csv');
    apply();
  }
  function drawTable() {
    matched.sort((a,b) => { const x = a[sortKey], y = b[sortKey]; if (x === null || x === undefined || x === '') return y === null || y === undefined || y === '' ? 0 : 1; if (y === null || y === undefined || y === '') return -1; return (numeric.has(sortKey) ? Number(x)-Number(y) : String(x).localeCompare(String(y),'en',{numeric:true})) * sortDirection; });
    const pages = Math.max(1,Math.ceil(matched.length/pageSize)); page = Math.min(page,pages);
    const visible = matched.slice((page-1)*pageSize,page*pageSize);
    const cell = (row,key) => key === 'ci_lower_caf' ? format(row.ci_lower_caf) + ' to ' + format(row.ci_upper_caf) : key === 'is_lead' ? '<span class="badge ' + (row.is_lead ? 'accent' : '') + '">' + (row.is_lead ? 'Yes' : 'No') + '</span>' : ['beta_caf','se_caf','ci_lower_caf','ci_upper_caf','p_value'].includes(key) ? format(row[key]) : escape(key === 'sex' ? names[row[key]] : row[key] ?? '—');
    document.getElementById('result-count').textContent = count(matched.length) + ' association records';
    document.getElementById('results-body').innerHTML = '<table><thead><tr>' + headers.map(([key,label]) => '<th><button class="sort-header" data-sort="' + key + '">' + label + (sortKey === key ? sortDirection === 1 ? ' ▲' : ' ▼' : '') + '</button></th>').join('') + '</tr></thead><tbody>' + (visible.length ? visible.map(row => '<tr>' + headers.map(([key]) => '<td class="' + (['variant_key','rsID','chromosome','position','REF','ALT','sex','measure'].includes(key) ? '' : 'mono') + '">' + cell(row,key) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + headers.length + '"><div class="empty">No matching associations</div></td></tr>') + '</tbody></table>';
    document.querySelectorAll('[data-sort]').forEach(button => button.onclick = () => { sortDirection = sortKey === button.dataset.sort ? -sortDirection : 1; sortKey = button.dataset.sort; drawTable(); });
    document.getElementById('pagination').innerHTML = '<span>Showing ' + (matched.length ? count((page-1)*pageSize+1) : '0') + '–' + count(Math.min(page*pageSize,matched.length)) + ' of ' + count(matched.length) + '</span><label>Per page <select id="page-size">' + [25,50,100].map(n => '<option ' + (n === pageSize ? 'selected' : '') + '>' + n + '</option>').join('') + '</select></label><div class="actions"><button id="previous" ' + (page === 1 ? 'disabled' : '') + '>Previous</button><span>' + page + ' / ' + pages + '</span><button id="next" ' + (page === pages ? 'disabled' : '') + '>Next</button></div>';
    document.getElementById('previous').onclick = () => { page--; drawTable(); }; document.getElementById('next').onclick = () => { page++; drawTable(); };
    document.getElementById('page-size').onchange = event => { pageSize = +event.target.value; page = 1; drawTable(); };
  }
  async function render() {
    const token = ++revision, [path,queryString] = (location.hash || '#/home').slice(2).split('?'), query = new URLSearchParams(queryString || '');
    current = catalog.diseases.find(d => d.id === query.get('disease')) || current;
    document.title = 'NeuroPsychAtlas · ' + current.name;
    document.querySelectorAll('[data-nav]').forEach(link => { link.href = url(link.dataset.nav); link.classList.toggle('active',link.dataset.nav === (path || 'home')); });
    try { if (path === 'results') await results(query,token); else if (path === 'downloads') downloads(); else home(); }
    catch (error) { if (token === revision) { main.innerHTML = '<div class="panel empty"><h2>Unable to load results</h2><p>' + escape(error.message) + '</p><button id="retry">Retry</button></div>'; document.getElementById('retry').onclick = render; } }
  }
  window.addEventListener('hashchange',() => { render(); window.scrollTo({top:0,behavior:'instant'}); });
  render();
})();
