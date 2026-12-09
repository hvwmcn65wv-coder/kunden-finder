/**
 * Kunden-Finder: Inhaber-Dienst (Google Apps Script)
 * Liest das Impressum einer Firmen-Website und gibt Inhaber / Geschäftsführer zurück.
 * Aufruf: <Web-App-URL>?urls=https://firma1.de|https://firma2.de
 */
function doGet(e) {
  var urls = String((e && e.parameter && e.parameter.urls) || '').split('|').filter(String).slice(0, 15);
  var out = {};
  if (urls.length) {
    var homes = fetchAll_(urls);
    var second = [], idx = [];
    urls.forEach(function (u, i) {
      var html = homes[i] || '';
      var res = parse_(html);
      if (res && /impressum|imprint|anbieterkennzeichnung/i.test(u)) { out[u] = res; return; }
      var imp = findImpressum_(html, u) || (origin_(u) + '/impressum');
      second.push(imp); idx.push(u);
    });
    var pages = fetchAll_(second);
    idx.forEach(function (u, i) {
      var r = parse_(pages[i] || '');
      if (!r) r = parse_(homes[urls.indexOf(u)] || '');
      out[u] = r ? Object.assign(r, { impressum: second[i] }) : { name: '', impressum: second[i] };
    });
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function fetchAll_(list) {
  if (!list.length) return [];
  var reqs = list.map(function (u) { return { url: u, muteHttpExceptions: true, followRedirects: true, validateHttpsCertificates: false, headers: { 'User-Agent': 'Mozilla/5.0 (Kunden-Finder)' } }; });
  try {
    return UrlFetchApp.fetchAll(reqs).map(function (r) { return r.getResponseCode() < 400 ? r.getContentText().slice(0, 400000) : ''; });
  } catch (err) {
    return list.map(function (u) { try { var r = UrlFetchApp.fetch(u, reqs[0]); return r.getResponseCode() < 400 ? r.getContentText() : ''; } catch (x) { return ''; } });
  }
}
function origin_(u) { var m = String(u).match(/^(https?:\/\/[^\/?#]+)/i); return m ? m[1] : u; }
function findImpressum_(html, base) {
  var re = /<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi, m;
  while ((m = re.exec(html))) {
    if (/impressum|imprint|anbieterkennzeichnung/i.test(m[1] + ' ' + m[2])) {
      var h = m[1];
      if (/^https?:/i.test(h)) return h;
      if (h.indexOf('//') === 0) return 'https:' + h;
      return origin_(base) + (h.charAt(0) === '/' ? '' : '/') + h;
    }
  }
  return '';
}
function parse_(html) { return parseImpressum(html); }
/* gleicher Parser wie in der App */
function parseImpressum(html) {
  if (!html) return null;
  var t = String(html)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|td|span|strong|b)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö').replace(/&uuml;/g, 'ü').replace(/&Auml;/g, 'Ä').replace(/&Ouml;/g, 'Ö').replace(/&Uuml;/g, 'Ü').replace(/&szlig;/g, 'ß').replace(/&#8211;|&ndash;/g, '-')
    .replace(/[ \t\r\f\v]+/g, ' ').replace(/\n\s*/g, '\n');
  var re = /(vertreten durch(?: den| die)?(?: alleinigen?)?(?: Geschäftsführer(?:in)?| Inhaber(?:in)?| Gesellschafter(?:in)?)?|vertretungsberechtigte[rn]? (?:Geschäftsführer(?:in)?|Gesellschafter(?:in)?|Person)|Geschäftsführer(?:in|innen)?|Geschäftsführung|Inhaber(?:in)?|Inh\.|Betreiber(?:in)?|Eigentümer(?:in)?)\s*(?:\([^)]*\))?\s*[:\-–]?\s*\n?\s*([^\n]{3,160})/gi;
  var m;
  while ((m = re.exec(t))) {
    var name = m[2]
      .split(/Registergericht|Handelsregister|Amtsgericht|Register|USt|Umsatzsteuer|Steuer|Telefon|Tel\.|Tel:|E-Mail|Email|Mail:|Sitz|Anschrift|HRB|HRA|Fax|Kontakt|Verantwortlich|Adresse|Straße|Str\.|\d{5}/i)[0]
      .replace(/^(der|die|den|Herrn?|Frau)\s+/i, '')
      .replace(/[\s,;:.\-–|]+$/, '').trim();
    if (name.length < 4 || name.length > 90) continue;
    if (/http|www\.|@|impressum|datenschutz|cookie|haftung|gemäß|angaben|inhalt|keine|nicht|siehe/i.test(name)) continue;
    if (!/[A-ZÄÖÜ][a-zäöüß]+\s+[A-ZÄÖÜ]/.test(name)) continue;
    var role = /inh|eigent|betreib/i.test(m[1]) ? 'Inhaber' : 'Geschäftsführer';
    return { name: name, role: role };
  }
  return null;
}
