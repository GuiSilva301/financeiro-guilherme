/**
 * Backup semanal no Google Drive e lembretes diários do Controle financeiro.
 * 1. Preencha PROJETO com o ID do projeto do Firebase.
 * 2. Execute a função "instalar" uma vez e autorize.
 */
const PROJETO = 'financeiro-guilherme-defd8';
const PASTA = 'Backups Financeiro';
const HORA_DO_AVISO = 7;
const COPIAS = 52; // backups semanais mantidos no Drive
const DOCS = 'https://firestore.googleapis.com/v1/projects/' + PROJETO + '/databases/(default)/documents';

function instalar() {
  if (!PROJETO) throw new Error('Preencha PROJETO no começo do código.');
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  ScriptApp.newTrigger('lembretes').timeBased().everyDays(1).atHour(HORA_DO_AVISO).create();
  backupSemanal();
  lembretes();
}

/* ---------- leitura do Firestore ---------- */
function busca_(url) {
  const r = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJETO },
    muteHttpExceptions: true
  });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('Firestore respondeu ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText());
}
function valor_(v) {
  if ('integerValue' in v) return Number(v.integerValue);
  if ('mapValue' in v) return campos_(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valor_);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
function campos_(f) {
  const o = {};
  Object.keys(f || {}).forEach(k => { o[k] = valor_(f[k]); });
  return o;
}
function documento_(caminho) {
  const d = busca_(DOCS + '/' + caminho);
  return d ? campos_(d.fields) : null;
}
function colecao_(caminho) {
  const tudo = {};
  let pagina = '';
  do {
    const r = busca_(DOCS + '/' + caminho + '?pageSize=300' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : '')) || {};
    (r.documents || []).forEach(d => { tudo[d.name.split('/').pop()] = campos_(d.fields); });
    pagina = r.nextPageToken;
  } while (pagina);
  return tudo;
}

/* ---------- backup ---------- */
function pasta_(nome, mae) {
  const onde = mae || DriveApp.getRootFolder(), achadas = onde.getFoldersByName(nome);
  return achadas.hasNext() ? achadas.next() : onde.createFolder(nome);
}
function backupSemanal() {
  const config = documento_('config/base');
  if (!config) throw new Error('Nenhum dado encontrado. O sistema já foi configurado?');
  const lancamentos = colecao_('lancamentos');
  Object.keys(lancamentos).forEach(id => {
    if (lancamentos[id].apagado) delete lancamentos[id];
    else { delete lancamentos[id].apagado; delete lancamentos[id].atualizado; }
  });
  const pasta = pasta_(PASTA), dia = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
  pasta.createFile('financeiro-' + dia + '.json', JSON.stringify({ versao: 1, criado: new Date().toISOString(), config: config, lancamentos: lancamentos }), 'application/json');

  // Comprovantes: cada um vira um arquivo, copiado uma vez só.
  const anexos = colecao_('anexos'), pa = pasta_('Comprovantes', pasta);
  Object.keys(anexos).forEach(id => {
    const a = anexos[id], nome = id + ' ' + a.nome;
    if (pa.getFilesByName(nome).hasNext()) return;
    const partes = colecao_('anexos/' + id + '/partes');
    const dados = Object.keys(partes).sort().map(k => partes[k].d).join('');
    pa.createFile(Utilities.newBlob(Utilities.base64Decode(dados), a.tipo, nome));
  });

  // Só limpa cópias antigas criadas por este script, depois que a nova já está salva.
  const velhos = [], it = pasta.getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^financeiro-\d{4}-\d\d-\d\d\.json$/.test(f.getName())) velhos.push(f); }
  velhos.sort((a, b) => a.getName() < b.getName() ? 1 : -1).slice(COPIAS).forEach(f => f.setTrashed(true));
}

/* ---------- lembretes ---------- */
function reais_(c) {
  const p = (c / 100).toFixed(2).split('.');
  return 'R$ ' + p[0].replace(/\B(?=(\d{3})+$)/g, '.') + ',' + p[1];
}
function lembretes() {
  const agenda = documento_('config/agenda'), itens = (agenda && agenda.itens) || [];
  const hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
  const linha = i => '- ' + i.titulo + ': ' + reais_(i.valor);
  const doDia = itens.filter(i => i.data === hoje), atrasadas = itens.filter(i => i.data < hoje);
  if (doDia.length) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Contas de hoje: ' + reais_(doDia.reduce((s, i) => s + i.valor, 0)),
      'Vencem hoje:\n' + doDia.map(linha).join('\n') +
      (atrasadas.length ? '\n\nAinda sem pagamento registrado:\n' + atrasadas.map(i => linha(i) + ' (venceu em ' + i.data.split('-').reverse().join('/') + ')').join('\n') : ''));
  }
  sincronizaAgenda_(itens.filter(i => i.data >= hoje), hoje);
}
/** Cria, atualiza e remove só os eventos feitos por este script. */
function sincronizaAgenda_(itens, hoje) {
  const props = PropertiesService.getScriptProperties(), cal = CalendarApp.getDefaultCalendar();
  const antes = {}, todas = props.getProperties();
  Object.keys(todas).filter(k => k.indexOf('ev-') === 0).forEach(k => { antes[k] = JSON.parse(todas[k]); });
  itens.forEach(i => {
    const k = 'ev-' + i.id, marca = i.data + '|' + i.valor + '|' + i.titulo, a = antes[k];
    delete antes[k];
    if (a && a.marca === marca) return;
    if (a) apaga_(cal, a.ev);
    const p = i.data.split('-').map(Number);
    const ev = cal.createAllDayEvent('Pagar ' + i.titulo + ' (' + reais_(i.valor) + ')', new Date(p[0], p[1] - 1, p[2], 12));
    ev.removeAllReminders();
    ev.addPopupReminder(15 * 60); // 9h da manhã do dia anterior
    props.setProperty(k, JSON.stringify({ ev: ev.getId(), marca: marca }));
  });
  // Pagas ou excluídas antes do vencimento saem da agenda; as passadas ficam como histórico.
  Object.keys(antes).forEach(k => {
    if (antes[k].marca.slice(0, 10) >= hoje) apaga_(cal, antes[k].ev);
    props.deleteProperty(k);
  });
}
function apaga_(cal, id) {
  const ev = cal.getEventById(id);
  if (ev) try { ev.deleteEvent(); } catch (e) { console.warn('Evento já removido: ' + id); }
}
