// VAT helper rules: pure functions, no DOM. Who charges VAT on a cross-border sale, at which rate, and what the
// invoice must say. Covers sellers in Germany, the UK and the other EU countries; services first, goods basic.
// Every figure and rule here has a source in SOURCES. Not tax advice: edge cases return verdict 'check'.

export const AS_OF = '2026-10-19';
export const LINK_BASE = 'https://hmsk.life';

// Standard VAT rates (%) as of AS_OF. Source: EU Taxes in Europe Database (TEDB), member states' own data.
// Last standard-rate changes: Finland 25.5 (1 Sep 2024), Estonia 24 (1 Jul 2025), Romania 21 (1 Aug 2025).
export const EU = {
  AT: [20, 'Austria', 'Österreich'], BE: [21, 'Belgium', 'Belgien'], BG: [20, 'Bulgaria', 'Bulgarien'],
  HR: [25, 'Croatia', 'Kroatien'], CY: [19, 'Cyprus', 'Zypern'], CZ: [21, 'Czechia', 'Tschechien'],
  DK: [25, 'Denmark', 'Dänemark'], EE: [24, 'Estonia', 'Estland'], FI: [25.5, 'Finland', 'Finnland'],
  FR: [20, 'France', 'Frankreich'], DE: [19, 'Germany', 'Deutschland'], GR: [24, 'Greece', 'Griechenland'],
  HU: [27, 'Hungary', 'Ungarn'], IE: [23, 'Ireland', 'Irland'], IT: [22, 'Italy', 'Italien'],
  LV: [21, 'Latvia', 'Lettland'], LT: [21, 'Lithuania', 'Litauen'], LU: [17, 'Luxembourg', 'Luxemburg'],
  MT: [18, 'Malta', 'Malta'], NL: [21, 'Netherlands', 'Niederlande'], PL: [23, 'Poland', 'Polen'],
  PT: [23, 'Portugal', 'Portugal'], RO: [21, 'Romania', 'Rumänien'], SK: [23, 'Slovakia', 'Slowakei'],
  SI: [22, 'Slovenia', 'Slowenien'], ES: [21, 'Spain', 'Spanien'], SE: [25, 'Sweden', 'Schweden'],
};
export const UK_RATE = 20;              // VAT Act 1994 s2, gov.uk/vat-rates
export const UK_THRESHOLD = 90000;      // £, registration threshold since 1 Apr 2024
export const UK_LOW_VALUE = 135;        // £, goods sold to UK consumers: seller charges UK VAT at sale
export const EU_MICRO = 10000;          // €, Art. 59c Directive / § 3a Abs. 5 S. 3, § 3c Abs. 4 UStG
export const DE_SMALL = [25000, 100000]; // €, § 19 UStG since 1 Jan 2025: last year / this year
export const OTHER = { GB: ['United Kingdom', 'Vereinigtes Königreich'], XX: ['outside the EU and UK', 'außerhalb von EU und UK'] };

export const SOURCES = {
  dir: 'https://eur-lex.europa.eu/eli/dir/2006/112/oj',
  reg282: 'https://eur-lex.europa.eu/eli/reg_impl/2011/282/oj',
  ustg3a: 'https://www.gesetze-im-internet.de/ustg_1980/__3a.html',
  ustg3c: 'https://www.gesetze-im-internet.de/ustg_1980/__3c.html',
  ustg4: 'https://www.gesetze-im-internet.de/ustg_1980/__4.html',
  ustg6: 'https://www.gesetze-im-internet.de/ustg_1980/__6.html',
  ustg6a: 'https://www.gesetze-im-internet.de/ustg_1980/__6a.html',
  ustg13b: 'https://www.gesetze-im-internet.de/ustg_1980/__13b.html',
  ustg14a: 'https://www.gesetze-im-internet.de/ustg_1980/__14a.html',
  ustg18a: 'https://www.gesetze-im-internet.de/ustg_1980/__18a.html',
  ustg18j: 'https://www.gesetze-im-internet.de/ustg_1980/__18j.html',
  ustg19: 'https://www.gesetze-im-internet.de/ustg_1980/__19.html',
  hmrc741a: 'https://www.gov.uk/guidance/vat-place-of-supply-of-services-notice-741a',
  hmrcRates: 'https://www.gov.uk/vat-rates',
  hmrcRegister: 'https://www.gov.uk/vat-registration/when-to-register',
  hmrcDigital: 'https://www.gov.uk/guidance/the-vat-rules-if-you-supply-digital-services-to-private-consumers',
  hmrc703: 'https://www.gov.uk/guidance/vat-on-goods-exported-from-the-uk-notice-703',
  hmrcLowValue: 'https://www.gov.uk/guidance/vat-and-overseas-goods-sold-directly-to-customers-in-the-uk',
  euRates: 'https://taxation-customs.ec.europa.eu/taxation/vat/vat-directive/vat-rates_en',
  oss: 'https://vat-one-stop-shop.ec.europa.eu/index_en',
  vies: 'https://ec.europa.eu/taxation_customs/vies/',
  evatr: 'https://www.bzst.de/DE/Unternehmen/Identifikationsnummern/Umsatzsteuer-Identifikationsnummer/eVatR/eVatR_node.html',
  hmrcCheck: 'https://www.gov.uk/check-uk-vat-number',
};

export const KINDS = ['consulting', 'digital', 'other', 'goods', 'special'];
export const isEU = c => Object.prototype.hasOwnProperty.call(EU, c);
export const countryName = (c, lang) => {
  const i = lang === 'de' ? 1 : 0;
  return isEU(c) ? EU[c][i + 1] : OTHER[c] ? OTHER[c][i] : c;
};
const rateOf = c => (c === 'GB' ? UK_RATE : isEU(c) ? EU[c][0] : null);
const fmt = (n, lang) => String(n).replace('.', lang === 'de' ? ',' : '.');
const L = (en, de) => ({ en, de });
const DIR_EN = 'Council Directive 2006/112/EC';
const DIR_DE = 'MwStSystRL';

/**
 * input: { seller, client, b2b, kind, small, under10k }
 *   seller: EU country code or 'GB'; client: EU code, 'GB' or 'XX' (rest of world)
 *   kind: consulting | digital | other | goods | special
 *   small: seller not VAT registered (DE: § 19 UStG Kleinunternehmer; UK: below the registration threshold)
 *   under10k: EU seller's cross-border B2C digital services + distance sales stay under €10,000 a year
 * returns { verdict, rate, rateCountry, reverseCharge, note, vatIdCheck, bothIds, oss, why[], todo[], ask[], refs[] }
 *   verdict: charge (seller adds VAT) | reverse (client accounts for VAT) | none (no VAT on the invoice)
 *            | zero (zero-rated / exempt export or intra-EU goods) | check (ask a Steuerberater)
 */
export function decide(raw) {
  const i = { seller: 'DE', client: 'DE', b2b: true, kind: 'consulting', small: false, under10k: false, ...raw };
  const r = { input: i, verdict: 'check', rate: null, rateCountry: null, reverseCharge: false, note: null,
    vatIdCheck: null, bothIds: false, oss: null, why: [], todo: [], ask: [], refs: ['dir'] };
  const S = i.seller, C = i.client, de = S === 'DE', sEU = isEU(S), cEU = isEU(C);
  const sn = l => countryName(S, l), cn = l => countryName(C, l);
  const charge = (country, why) => {
    r.verdict = 'charge'; r.rateCountry = country; r.rate = rateOf(country);
    r.note = L(`VAT ${fmt(r.rate, 'en')} % (${countryName(country, 'en')})`, `Umsatzsteuer ${fmt(r.rate, 'de')} % (${countryName(country, 'de')})`);
    if (why) r.why.push(why);
  };
  if (!(sEU || S === 'GB') || !(cEU || C === 'GB' || C === 'XX') || !KINDS.includes(i.kind)) {
    r.ask.push(L('This combination is not covered.', 'Diese Kombination ist nicht abgedeckt.'));
    return r;
  }

  if (i.kind === 'special') {
    r.why.push(L(
      'Land and property services, admission to events (also live-streamed ones), education and training events, passenger transport, restaurant and catering, vehicle hire and intermediary services each have their own place-of-supply rule (Articles 46 to 57 of the VAT Directive, § 3a Abs. 3, § 3b, § 3e UStG). Some domestic B2B services in Germany (construction, cleaning of buildings, scrap) also fall under the domestic reverse charge of § 13b Abs. 2 UStG.',
      'Leistungen im Zusammenhang mit Grundstücken, Eintritt zu Veranstaltungen (auch online übertragenen), Unterricht und Seminare, Personenbeförderung, Restaurant- und Verpflegungsleistungen, Fahrzeugvermietung und Vermittlungsleistungen haben jeweils einen eigenen Leistungsort (Art. 46 bis 57 MwStSystRL, § 3a Abs. 3, § 3b, § 3e UStG). Manche Inlandsleistungen zwischen Unternehmen (Bau, Gebäudereinigung, Schrott) fallen außerdem unter § 13b Abs. 2 UStG.'));
    r.ask.push(L('Ask a Steuerberater (tax adviser): the answer depends on where the service is physically performed or used.', 'Fragen Sie eine Steuerberatung: Die Antwort hängt davon ab, wo die Leistung tatsächlich erbracht oder genutzt wird.'));
    r.refs.push('ustg3a', 'ustg13b', 'hmrc741a');
    return r;
  }

  if (i.kind === 'goods') goods(i, r, charge, sn, cn);
  else if (S === C) {
    charge(S, L(
      `Seller and client are both in ${sn('en')}: domestic sale, the VAT of ${sn('en')} applies.`,
      `Verkäufer und Kunde sitzen beide in ${sn('de')}: Inlandsumsatz, es gilt die Umsatzsteuer von ${sn('de')}.`));
    r.refs.push(de ? 'ustg3a' : S === 'GB' ? 'hmrc741a' : 'euRates');
  } else if (i.b2b) b2bService(i, r, sn, cn);
  else b2cService(i, r, charge, sn, cn);

  smallBusiness(i, r);
  if (i.b2b && S !== C && i.kind !== 'goods') r.why.push(L(
    'B2B means your client buys as a business. In the EU, the usual proof is a valid VAT ID; without one you may have to treat the client as a private person (Article 18 of Regulation 282/2011).',
    'B2B heißt: Ihr Kunde kauft als Unternehmer. In der EU ist der übliche Nachweis eine gültige USt-IdNr.; ohne sie müssen Sie den Kunden unter Umständen wie eine Privatperson behandeln (Art. 18 DVO 282/2011).'));
  if (i.b2b && S !== C) r.refs.push('reg282');
  if (r.rateCountry && r.rateCountry !== 'GB') r.refs.push('euRates');
  if (r.rateCountry === 'GB') r.refs.push('hmrcRates');
  r.refs = [...new Set(r.refs)];
  return r;
}

function b2bService(i, r, sn, cn) {
  const S = i.seller, C = i.client, de = S === 'DE', sEU = isEU(S), cEU = isEU(C);
  r.why.push(L(
    `General rule for business clients: the service is taxed where the client is established (${S === 'GB' ? 'VAT Act 1994 s7A' : 'Article 44 VAT Directive' + (de ? ', § 3a Abs. 2 UStG' : '')}). So you charge no VAT in ${sn('en')}.`,
    `Grundregel bei Unternehmern als Kunden: Die Leistung wird dort besteuert, wo der Kunde sitzt (${S === 'GB' ? 's7A VAT Act 1994' : 'Art. 44 MwStSystRL' + (de ? ', § 3a Abs. 2 UStG' : '')}). In ${sn('de')} fällt daher keine Umsatzsteuer an.`));
  r.refs.push(S === 'GB' ? 'hmrc741a' : de ? 'ustg3a' : 'dir');
  if (sEU && cEU) {
    r.verdict = 'reverse'; r.reverseCharge = true; r.rate = 0; r.vatIdCheck = 'vies'; r.bothIds = true;
    r.note = L(
      `Reverse charge: VAT to be accounted for by the recipient (Article 196 ${DIR_EN}).`,
      `Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge, Art. 196 ${DIR_DE}${de ? ', § 13b UStG' : ''}).`);
    r.why.push(L(
      `The client in ${cn('en')} accounts for the VAT in their own return (reverse charge). The invoice shows no VAT, both VAT IDs and the words "Reverse charge" (Article 226 point 11a VAT Directive${de ? ', § 14a Abs. 1 and 5 UStG' : ''}).`,
      `Der Kunde in ${cn('de')} meldet die Steuer selbst an (Reverse Charge). Die Rechnung zeigt keine Umsatzsteuer, beide USt-IdNr. und den Hinweis "Steuerschuldnerschaft des Leistungsempfängers" (Art. 226 Nr. 11a MwStSystRL${de ? ', § 14a Abs. 1 und 5 UStG' : ''}).`));
    r.todo.push(de
      ? L('Report the sale in the Zusammenfassende Meldung (recapitulative statement) to the BZSt (§ 18a UStG) and in your VAT return (USt-Voranmeldung, line 21).', 'Den Umsatz in der Zusammenfassenden Meldung an das BZSt (§ 18a UStG) und in der USt-Voranmeldung (Kennzahl 21) melden.')
      : L('Report the sale in your recapitulative statement (EC Sales List, Article 262 VAT Directive).', 'Den Umsatz in der Zusammenfassenden Meldung Ihres Landes melden (Art. 262 MwStSystRL).'));
    if (de) r.refs.push('ustg13b', 'ustg14a', 'ustg18a');
  } else {
    r.verdict = 'none'; r.rate = 0;
    r.vatIdCheck = cEU ? 'vies' : C === 'GB' ? 'hmrc' : 'proof';
    if (S === 'GB') {
      r.reverseCharge = cEU;
      r.note = L(
        'Outside the scope of UK VAT: place of supply is where the customer belongs (VAT Act 1994, s7A).' + (cEU ? ` Reverse charge: VAT to be accounted for by the recipient (Article 196 ${DIR_EN}).` : ''),
        'Im Vereinigten Königreich nicht steuerbar: Leistungsort ist der Sitz des Kunden (s7A VAT Act 1994).' + (cEU ? ` Steuerschuldnerschaft des Leistungsempfängers (Art. 196 ${DIR_DE}).` : ''));
      if (C === 'DE') r.why.push(L(
        'Your German client reports the VAT under § 13b Abs. 2 Nr. 1 and Abs. 5 UStG (services from a supplier abroad).',
        'Ihr deutscher Kunde meldet die Steuer nach § 13b Abs. 2 Nr. 1, Abs. 5 UStG an (Leistung eines im Ausland ansässigen Unternehmers).'));
      if (C === 'DE') r.refs.push('ustg13b');
      r.todo.push(L('Keep proof that the client is a business (VAT ID, company registration). UK sellers no longer file EC Sales Lists for services.', 'Nachweis aufbewahren, dass der Kunde ein Unternehmen ist (USt-IdNr., Handelsregister). Für Dienstleistungen gibt es aus dem UK keine Zusammenfassende Meldung mehr.'));
    } else {
      r.reverseCharge = C === 'GB';
      r.note = de
        ? L(`Not subject to German VAT: place of supply is the customer's country (Section 3a(2) UStG, Article 44 ${DIR_EN}).` + (C === 'GB' ? ' Reverse charge: the customer accounts for any VAT due.' : ''),
            'Nicht im Inland steuerbare Leistung (§ 3a Abs. 2 UStG).' + (C === 'GB' ? ' Steuerschuldnerschaft des Leistungsempfängers.' : ''))
        : L(`Not subject to VAT in ${sn('en')}: place of supply is the customer's country (Article 44 ${DIR_EN}).` + (C === 'GB' ? ' Reverse charge: the customer accounts for any VAT due.' : ''),
            `In ${sn('de')} nicht steuerbar: Leistungsort ist das Land des Kunden (Art. 44 ${DIR_DE}).` + (C === 'GB' ? ' Steuerschuldnerschaft des Leistungsempfängers.' : ''));
      r.why.push(C === 'GB'
        ? L('A UK business client accounts for UK VAT itself under the reverse charge (HMRC VAT Notice 741A).', 'Ein britischer Unternehmenskunde meldet die UK-VAT selbst an (Reverse Charge, HMRC VAT Notice 741A).')
        : L('Outside the EU and UK, the client\'s country decides whether its own VAT or sales tax applies, usually paid by the client.', 'Außerhalb von EU und UK entscheidet das Land des Kunden, ob dort Steuer anfällt; meist trägt sie der Kunde selbst.'));
      if (C === 'GB') r.refs.push('hmrc741a');
      r.todo.push(de
        ? L('Declare the sale in your USt-Voranmeldung as a non-taxable service (line 45). No Zusammenfassende Meldung for clients outside the EU.', 'Den Umsatz in der USt-Voranmeldung als nicht steuerbare Leistung melden (Kennzahl 45). Keine Zusammenfassende Meldung für Kunden außerhalb der EU.')
        : L('Keep proof that the client is a business abroad.', 'Nachweis aufbewahren, dass der Kunde ein Unternehmen im Ausland ist.'));
    }
  }
}

function b2cService(i, r, charge, sn, cn) {
  const S = i.seller, C = i.client, de = S === 'DE', sEU = isEU(S), cEU = isEU(C), uk = S === 'GB';
  if (i.kind === 'other') {
    charge(S, L(
      `General rule for private clients: the service is taxed where the seller is established (${uk ? 'VAT Act 1994 s7A' : 'Article 45 VAT Directive' + (de ? ', § 3a Abs. 1 UStG' : '')}), so you charge the VAT of ${sn('en')}.`,
      `Grundregel bei Privatkunden: Die Leistung wird am Sitz des Verkäufers besteuert (${uk ? 's7A VAT Act 1994' : 'Art. 45 MwStSystRL' + (de ? ', § 3a Abs. 1 UStG' : '')}), Sie berechnen also die Umsatzsteuer von ${sn('de')}.`));
    r.ask.push(L(
      'Many services have their own rule (work on goods, intermediaries, events, transport, property). If yours is one of them, choose "special case" or ask a Steuerberater.',
      'Viele Leistungen haben eine eigene Regel (Arbeiten an Gegenständen, Vermittlung, Veranstaltungen, Beförderung, Grundstücke). Wenn Ihre dazugehört, wählen Sie "Sonderfall" oder fragen Sie eine Steuerberatung.'));
    r.refs.push(uk ? 'hmrc741a' : de ? 'ustg3a' : 'dir');
    return;
  }
  if (i.kind === 'consulting') {
    if (sEU && cEU) {
      charge(S, L(
        `Inside the EU, consulting, IT, design and similar services to private clients are taxed where the seller is (Article 45 VAT Directive${de ? ', § 3a Abs. 1 UStG' : ''}): you charge the VAT of ${sn('en')}.`,
        `Innerhalb der EU werden Beratung, IT, Design und ähnliche Leistungen an Privatkunden am Sitz des Verkäufers besteuert (Art. 45 MwStSystRL${de ? ', § 3a Abs. 1 UStG' : ''}): Sie berechnen die Umsatzsteuer von ${sn('de')}.`));
      r.refs.push(de ? 'ustg3a' : 'dir');
    } else if (sEU) {
      r.verdict = 'none'; r.rate = 0;
      r.note = de
        ? L(`Not subject to German VAT: place of supply is outside the EU (Section 3a(4) UStG, Article 59 ${DIR_EN}).`, 'Nicht im Inland steuerbare Leistung (§ 3a Abs. 4 UStG, Art. 59 MwStSystRL).')
        : L(`Not subject to EU VAT: place of supply is outside the EU (Article 59 ${DIR_EN}).`, `Nicht steuerbar in der EU: Leistungsort außerhalb der EU (Art. 59 ${DIR_DE}).`);
      r.why.push(L(
        `Consulting, legal, accounting, IT, data, advertising, translation and licensing services to a private client who lives outside the EU are taxed where the client lives (Article 59 VAT Directive${de ? ', § 3a Abs. 4 UStG' : ''}). No EU VAT on the invoice.`,
        `Beratung, Rechts- und Steuerberatung, IT, Datenverarbeitung, Werbung, Übersetzung und Lizenzen an Privatkunden mit Wohnsitz außerhalb der EU werden am Wohnsitz des Kunden besteuert (Art. 59 MwStSystRL${de ? ', § 3a Abs. 4 UStG' : ''}). Keine EU-Umsatzsteuer auf der Rechnung.`));
      r.todo.push(L('Keep evidence that the client lives outside the EU (address, bank, IP or phone country).', 'Belege aufbewahren, dass der Kunde außerhalb der EU wohnt (Adresse, Bank, IP-Adresse oder Telefonland).'));
      r.refs.push(de ? 'ustg3a' : 'dir');
    } else {
      r.verdict = 'none'; r.rate = 0;
      r.note = L('Outside the scope of UK VAT: the customer belongs outside the UK (VAT Act 1994, Schedule 4A, paragraph 16).', 'Im Vereinigten Königreich nicht steuerbar: Der Kunde ist außerhalb des UK ansässig (VAT Act 1994, Schedule 4A, Paragraph 16).');
      r.why.push(L(
        'Since 1 January 2021, consulting, legal, accounting, data, advertising and similar "paragraph 16" services to private clients who belong outside the UK, including the EU, are outside the scope of UK VAT (HMRC VAT Notice 741A).',
        'Seit dem 1. Januar 2021 sind Beratung, Rechts- und Steuerberatung, Datenverarbeitung, Werbung und ähnliche Leistungen nach "Paragraph 16" an Privatkunden außerhalb des UK, auch in der EU, nicht UK-steuerbar (HMRC VAT Notice 741A).'));
      if (cEU) r.ask.push(L(
        'Some EU countries tax such services if they are used inside their territory ("use and enjoyment", Article 59a VAT Directive). For large or regular sales to one country, ask a Steuerberater.',
        'Einige EU-Staaten besteuern solche Leistungen, wenn sie dort genutzt werden (Art. 59a MwStSystRL, "Nutzung und Auswertung"). Bei größeren oder regelmäßigen Umsätzen in ein Land: Steuerberatung fragen.'));
      r.refs.push('hmrc741a');
    }
    return;
  }
  // digital: electronically supplied services to consumers are taxed where the consumer lives (Article 58)
  r.refs.push('hmrcDigital', 'oss');
  if (sEU && cEU) {
    if (i.under10k) {
      charge(S, L(
        `Digital services to private clients are taxed where the client lives (Article 58), but while your cross-border B2C digital services and distance sales in the EU stay under €${EU_MICRO.toLocaleString('en')} a year (this and last year), you may charge the VAT of ${sn('en')} instead (Article 59c VAT Directive${de ? ', § 3a Abs. 5 UStG' : ''}).`,
        `Digitale Leistungen an Privatkunden werden am Wohnsitz des Kunden besteuert (Art. 58), aber solange Ihre grenzüberschreitenden B2C-Digitalleistungen und Fernverkäufe in der EU unter ${EU_MICRO.toLocaleString('de')} € im Jahr bleiben (laufendes und Vorjahr), dürfen Sie die Umsatzsteuer von ${sn('de')} berechnen (Art. 59c MwStSystRL${de ? ', § 3a Abs. 5 UStG' : ''}).`));
      r.todo.push(L(`Watch the €${EU_MICRO.toLocaleString('en')} threshold: from the sale that crosses it, charge the client country's VAT through the OSS.`, `Die Grenze von ${EU_MICRO.toLocaleString('de')} € im Blick behalten: Ab dem Umsatz, mit dem sie überschritten wird, gilt die Steuer des Kundenlandes über den OSS.`));
    } else {
      charge(C, L(
        `Digital services delivered automatically (downloads, software as a service, streaming, e-courses without a live teacher) to private clients are taxed where the client lives (Article 58 VAT Directive${de ? ', § 3a Abs. 5 UStG' : ''}): the VAT of ${cn('en')} at ${fmt(rateOf(C), 'en')} %.`,
        `Automatisiert erbrachte digitale Leistungen (Downloads, Software as a Service, Streaming, E-Kurse ohne Live-Lehrer) an Privatkunden werden am Wohnsitz des Kunden besteuert (Art. 58 MwStSystRL${de ? ', § 3a Abs. 5 UStG' : ''}): Umsatzsteuer von ${cn('de')} mit ${fmt(rateOf(C), 'de')} %.`));
      r.oss = 'union';
      r.note = L(`VAT ${fmt(r.rate, 'en')} % (${cn('en')}), declared through the One-Stop Shop (OSS).`, `Umsatzsteuer ${fmt(r.rate, 'de')} % (${cn('de')}), erklärt über den One-Stop-Shop (OSS).`);
      r.todo.push(de
        ? L('Register for the EU One-Stop Shop at the BZSt and file the quarterly OSS return (§ 18j UStG) instead of registering in each country.', 'Beim BZSt für den One-Stop-Shop (OSS) registrieren und die vierteljährliche OSS-Erklärung abgeben (§ 18j UStG), statt sich in jedem Land zu registrieren.')
        : L('Register for the EU One-Stop Shop (Union scheme) in your own country and file the quarterly OSS return.', 'Im eigenen Land für den One-Stop-Shop (EU-Regelung) registrieren und die vierteljährliche OSS-Erklärung abgeben.'));
      r.ask.push(L('Some digital products (e-books, online newspapers) have reduced rates in many countries; this tool shows the standard rate.', 'Für manche digitalen Produkte (E-Books, Online-Zeitungen) gelten in vielen Ländern ermäßigte Sätze; das Tool zeigt den Regelsatz.'));
      if (de) r.refs.push('ustg18j');
    }
    if (de) r.refs.push('ustg3a');
    r.todo.push(L('Keep two non-contradictory pieces of evidence of where the client lives (billing address, IP address, bank, SIM country; Article 24b Regulation 282/2011).', 'Zwei sich nicht widersprechende Nachweise für den Wohnsitz des Kunden aufbewahren (Rechnungsadresse, IP-Adresse, Bank, SIM-Land; Art. 24b DVO 282/2011).'));
    r.refs.push('reg282');
  } else if (sEU && C === 'GB') {
    charge('GB', L(
      'Digital services to UK consumers are taxed in the UK. A seller from abroad must register for UK VAT from the first sale, there is no threshold (HMRC VAT Notice 741A).',
      'Digitale Leistungen an Verbraucher im UK werden im UK besteuert. Ein ausländischer Verkäufer muss sich ab dem ersten Umsatz für die UK-VAT registrieren, es gibt keine Schwelle (HMRC VAT Notice 741A).'));
    r.todo.push(L('Register with HMRC for UK VAT and charge 20 %.', 'Bei HMRC für die UK-VAT registrieren und 20 % berechnen.'));
    r.ask.push(L('Registering abroad has consequences (returns, a UK VAT number on invoices). Ask a Steuerberater before the first sale.', 'Eine Registrierung im Ausland hat Folgen (Erklärungen, britische VAT-Nummer auf der Rechnung). Vor dem ersten Verkauf Steuerberatung fragen.'));
    r.refs.push('hmrc741a');
  } else if (sEU) {
    r.verdict = 'none'; r.rate = 0;
    r.note = L(`Not subject to EU VAT: the customer lives outside the EU (Article 58 ${DIR_EN}).`, `Nicht steuerbar in der EU: Der Kunde wohnt außerhalb der EU (Art. 58 ${DIR_DE}).`);
    r.why.push(L('Digital services are taxed where the private client lives. Outside the EU, that country decides.', 'Digitale Leistungen werden am Wohnsitz des Privatkunden besteuert. Außerhalb der EU entscheidet dieses Land.'));
    r.ask.push(L('Many countries (Switzerland, Norway, Australia, some US states and others) require foreign sellers of digital services to register from a threshold. Check the client country or ask a Steuerberater.', 'Viele Länder (Schweiz, Norwegen, Australien, einige US-Bundesstaaten und andere) verlangen ab einer Schwelle eine Registrierung ausländischer Anbieter digitaler Leistungen. Prüfen Sie das Kundenland oder fragen Sie eine Steuerberatung.'));
  } else if (cEU) {
    charge(C, L(
      `Digital services to EU consumers are taxed where the client lives: the VAT of ${cn('en')} at ${fmt(rateOf(C), 'en')} %. UK sellers have no €10,000 threshold and declare it through the EU non-Union One-Stop Shop (HMRC guidance, Article 358a VAT Directive).`,
      `Digitale Leistungen an Verbraucher in der EU werden am Wohnsitz des Kunden besteuert: Umsatzsteuer von ${cn('de')} mit ${fmt(rateOf(C), 'de')} %. Für Verkäufer aus dem UK gibt es keine 10.000-€-Schwelle; die Erklärung läuft über den Nicht-EU-One-Stop-Shop (HMRC, Art. 358a MwStSystRL).`));
    r.oss = 'non-union';
    r.note = L(`VAT ${fmt(r.rate, 'en')} % (${cn('en')}), declared through the non-Union One-Stop Shop (OSS).`, `Umsatzsteuer ${fmt(r.rate, 'de')} % (${cn('de')}), erklärt über den Nicht-EU-One-Stop-Shop (OSS).`);
    r.todo.push(L('Register for the non-Union OSS in one EU country of your choice and file quarterly OSS returns. Do not charge UK VAT on these sales.', 'In einem EU-Land Ihrer Wahl für den Nicht-EU-OSS registrieren und vierteljährlich erklären. Auf diese Umsätze keine UK-VAT berechnen.'));
  } else {
    r.verdict = 'none'; r.rate = 0;
    r.note = L('Outside the scope of UK VAT: the customer belongs outside the UK (HMRC VAT Notice 741A).', 'Im Vereinigten Königreich nicht steuerbar: Der Kunde ist außerhalb des UK ansässig (HMRC VAT Notice 741A).');
    r.why.push(L('Digital services to private clients outside the UK are taxed where the client lives, not in the UK.', 'Digitale Leistungen an Privatkunden außerhalb des UK werden am Wohnsitz des Kunden besteuert, nicht im UK.'));
    r.ask.push(L('The client country may require you to register for its VAT or GST. Check it or ask a tax adviser.', 'Das Kundenland kann eine Registrierung für seine Umsatzsteuer verlangen. Prüfen Sie das oder fragen Sie eine Steuerberatung.'));
    r.refs.push('hmrc741a');
  }
}

function goods(i, r, charge, sn, cn) {
  const S = i.seller, C = i.client, de = S === 'DE', sEU = isEU(S), cEU = isEU(C);
  r.ask.push(L('Goods: this tool covers the basic cases only. Excise goods, new vehicles, chain transactions, call-off stock, Northern Ireland and online marketplaces have extra rules. Ask a Steuerberater.',
    'Waren: Das Tool deckt nur die Grundfälle ab. Verbrauchsteuerpflichtige Waren, neue Fahrzeuge, Reihengeschäfte, Konsignationslager, Nordirland und Online-Marktplätze haben eigene Regeln. Fragen Sie eine Steuerberatung.'));
  if (S === C) {
    charge(S, L(`Goods shipped within ${sn('en')}: domestic sale with the VAT of ${sn('en')}.`, `Waren innerhalb von ${sn('de')}: Inlandsumsatz mit der Umsatzsteuer von ${sn('de')}.`));
    return;
  }
  if (sEU && cEU && i.b2b) {
    r.verdict = 'zero'; r.rate = 0; r.vatIdCheck = 'vies'; r.bothIds = true;
    r.note = de
      ? L(`VAT-exempt intra-Community supply (Article 138 ${DIR_EN}, Section 4 No. 1(b) and Section 6a UStG).`, 'Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b i. V. m. § 6a UStG).')
      : L(`VAT-exempt intra-Community supply (Article 138 ${DIR_EN}).`, `Steuerfreie innergemeinschaftliche Lieferung (Art. 138 ${DIR_DE}).`);
    r.why.push(L(`Goods to a business in another EU country are exempt in ${sn('en')}; the client pays VAT on the intra-Community acquisition in ${cn('en')}. Conditions: the client's valid VAT ID, the goods leave ${sn('en')}, and the sale is in your recapitulative statement.`,
      `Waren an ein Unternehmen in einem anderen EU-Land sind in ${sn('de')} steuerfrei; der Kunde versteuert den innergemeinschaftlichen Erwerb in ${cn('de')}. Voraussetzungen: gültige USt-IdNr. des Kunden, die Ware verlässt ${sn('de')}, und der Umsatz steht in der Zusammenfassenden Meldung.`));
    r.todo.push(de
      ? L('Keep proof of transport (Gelangensbestätigung, § 17b UStDV) and report in the Zusammenfassende Meldung (§ 18a UStG).', 'Gelangensbestätigung aufbewahren (§ 17b UStDV) und in der Zusammenfassenden Meldung melden (§ 18a UStG).')
      : L('Keep proof of transport (Article 45a Regulation 282/2011) and report in your recapitulative statement.', 'Transportnachweis aufbewahren (Art. 45a DVO 282/2011) und in der Zusammenfassenden Meldung melden.'));
    if (de) r.refs.push('ustg4', 'ustg6a', 'ustg18a');
    return;
  }
  if (sEU && cEU) {
    if (i.under10k) {
      charge(S, L(`Distance sales of goods to private clients in the EU: while your cross-border B2C sales stay under €${EU_MICRO.toLocaleString('en')} a year, the VAT of ${sn('en')} applies (Article 59c VAT Directive${de ? ', § 3c Abs. 4 UStG' : ''}).`,
        `Fernverkäufe von Waren an Privatkunden in der EU: Solange Ihre grenzüberschreitenden B2C-Umsätze unter ${EU_MICRO.toLocaleString('de')} € im Jahr bleiben, gilt die Umsatzsteuer von ${sn('de')} (Art. 59c MwStSystRL${de ? ', § 3c Abs. 4 UStG' : ''}).`));
    } else {
      charge(C, L(`Distance sales of goods to private clients in the EU are taxed where the goods arrive (Article 33 VAT Directive${de ? ', § 3c UStG' : ''}): the VAT of ${cn('en')} at ${fmt(rateOf(C), 'en')} %, declared through the OSS.`,
        `Fernverkäufe von Waren an Privatkunden in der EU werden im Ankunftsland besteuert (Art. 33 MwStSystRL${de ? ', § 3c UStG' : ''}): Umsatzsteuer von ${cn('de')} mit ${fmt(rateOf(C), 'de')} %, erklärt über den OSS.`));
      r.oss = 'union';
      r.note = L(`VAT ${fmt(r.rate, 'en')} % (${cn('en')}), declared through the One-Stop Shop (OSS).`, `Umsatzsteuer ${fmt(r.rate, 'de')} % (${cn('de')}), erklärt über den One-Stop-Shop (OSS).`);
      r.refs.push('oss');
      if (de) r.refs.push('ustg18j');
    }
    if (de) r.refs.push('ustg3c');
    return;
  }
  if (sEU) {
    r.verdict = 'zero'; r.rate = 0;
    r.note = de
      ? L(`VAT-exempt export (Article 146 ${DIR_EN}, Section 4 No. 1(a) and Section 6 UStG).`, 'Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1 Buchst. a i. V. m. § 6 UStG).')
      : L(`VAT-exempt export (Article 146 ${DIR_EN}).`, `Steuerfreie Ausfuhrlieferung (Art. 146 ${DIR_DE}).`);
    r.why.push(L(`Goods that leave the EU are exempt in ${sn('en')}. The client pays import VAT and duties in their country.`, `Waren, die die EU verlassen, sind in ${sn('de')} steuerfrei. Der Kunde zahlt Einfuhrumsatzsteuer und Zoll in seinem Land.`));
    r.todo.push(L('Keep the customs export proof (exit confirmation, in Germany the ATLAS "Ausgangsvermerk").', 'Den Ausfuhrnachweis aufbewahren (in Deutschland den ATLAS-Ausgangsvermerk).'));
    if (C === 'GB' && !i.b2b) r.ask.push(L(`Goods worth £${UK_LOW_VALUE} or less sent to UK consumers: the seller must register for UK VAT and charge it at the sale (HMRC).`, `Waren bis ${UK_LOW_VALUE} £ an Verbraucher im UK: Der Verkäufer muss sich für die UK-VAT registrieren und sie beim Verkauf berechnen (HMRC).`));
    if (C === 'GB' && !i.b2b) r.refs.push('hmrcLowValue');
    if (de) r.refs.push('ustg4', 'ustg6');
    return;
  }
  r.verdict = 'zero'; r.rate = 0;
  r.note = L('Zero-rated export of goods (VAT Act 1994, s30(6); HMRC VAT Notice 703).', 'Ausfuhrlieferung, im Vereinigten Königreich zum Nullsatz (s30(6) VAT Act 1994, HMRC VAT Notice 703).');
  r.why.push(L('Goods that leave the UK are zero-rated if you keep export evidence. The client pays import VAT in their country.', 'Waren, die das UK verlassen, sind mit Ausfuhrnachweis zum Nullsatz. Der Kunde zahlt die Einfuhrumsatzsteuer in seinem Land.'));
  r.todo.push(L('Keep official or commercial export evidence for 6 years (HMRC VAT Notice 703).', 'Ausfuhrnachweise 6 Jahre aufbewahren (HMRC VAT Notice 703).'));
  if (cEU && !i.b2b) r.ask.push(L('Parcels worth €150 or less to EU consumers: you can collect the EU VAT at the sale through the Import One-Stop Shop (IOSS). Ask a Steuerberater.', 'Sendungen bis 150 € an Verbraucher in der EU: Die EU-Umsatzsteuer kann beim Verkauf über den Import-One-Stop-Shop (IOSS) erhoben werden. Fragen Sie eine Steuerberatung.'));
  r.refs.push('hmrc703');
}

function smallBusiness(i, r) {
  if (!i.small) return;
  const S = i.seller;
  if (S === 'DE') {
    r.refs.push('ustg19');
    if (r.verdict === 'charge' && r.rateCountry === 'DE') {
      r.verdict = 'none'; r.rate = 0;
      r.note = L('No VAT charged: small business exemption under Section 19 UStG (Kleinunternehmerregelung).', 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.');
      r.why.push(L(`As a Kleinunternehmer (revenue last year up to €${DE_SMALL[0].toLocaleString('en')}, this year up to €${DE_SMALL[1].toLocaleString('en')}, § 19 UStG since 2025) you charge no German VAT and show no VAT on the invoice.`,
        `Als Kleinunternehmer (Umsatz im Vorjahr bis ${DE_SMALL[0].toLocaleString('de')} €, im laufenden Jahr bis ${DE_SMALL[1].toLocaleString('de')} €, § 19 UStG seit 2025) berechnen Sie keine Umsatzsteuer und weisen keine aus.`));
    } else {
      r.ask.push(L('Kleinunternehmer selling abroad: § 19 UStG only covers sales taxed in Germany. For EU B2B services you still need a USt-IdNr. and a Zusammenfassende Meldung; OSS and foreign registrations still apply. Ask a Steuerberater.',
        'Kleinunternehmer mit Auslandsumsätzen: § 19 UStG gilt nur für in Deutschland steuerbare Umsätze. Für EU-B2B-Leistungen brauchen Sie trotzdem eine USt-IdNr. und die Zusammenfassende Meldung; OSS und Registrierungen im Ausland gelten weiter. Fragen Sie eine Steuerberatung.'));
    }
  } else if (S === 'GB') {
    r.refs.push('hmrcRegister');
    if (r.verdict === 'charge' && r.rateCountry === 'GB') {
      r.verdict = 'none'; r.rate = 0;
      r.note = L('No VAT charged: the supplier is not registered for VAT.', 'Keine Umsatzsteuer: Der Leistende ist nicht für die VAT registriert.');
      r.why.push(L(`Below the UK registration threshold (£${UK_THRESHOLD.toLocaleString('en')} taxable turnover in any 12 months) and not registered, you charge no VAT and must not show a VAT number.`,
        `Unter der britischen Registrierungsschwelle (${UK_THRESHOLD.toLocaleString('de')} £ steuerpflichtiger Umsatz in 12 Monaten) und nicht registriert: keine VAT berechnen und keine VAT-Nummer angeben.`));
    } else {
      r.ask.push(L('Not VAT registered but selling abroad: the UK threshold does not cover EU OSS or foreign registrations. Ask a tax adviser.', 'Nicht für die VAT registriert, aber Auslandsumsätze: Die britische Schwelle gilt nicht für den EU-OSS oder Registrierungen im Ausland. Fragen Sie eine Steuerberatung.'));
    }
  }
}

// Self-test: one case per branch. Run in the browser (shown on the page) and by node --test.
export const CASES = [
  ['DE→DE B2B consulting: 19 %', { seller: 'DE', client: 'DE', b2b: true, kind: 'consulting' }, { verdict: 'charge', rate: 19, rateCountry: 'DE' }],
  ['DE→FR B2B consulting: reverse charge + VIES', { seller: 'DE', client: 'FR', kind: 'consulting' }, { verdict: 'reverse', rate: 0, reverseCharge: true, vatIdCheck: 'vies', bothIds: true }],
  ['DE→GB B2B: not taxable, HMRC check', { seller: 'DE', client: 'GB', kind: 'other' }, { verdict: 'none', vatIdCheck: 'hmrc', reverseCharge: true }],
  ['DE→US B2B: not taxable, proof of business', { seller: 'DE', client: 'XX', kind: 'consulting' }, { verdict: 'none', vatIdCheck: 'proof' }],
  ['DE→AT B2C consulting: German 19 %', { seller: 'DE', client: 'AT', b2b: false, kind: 'consulting' }, { verdict: 'charge', rate: 19, rateCountry: 'DE' }],
  ['DE→US B2C consulting: § 3a Abs. 4, no VAT', { seller: 'DE', client: 'XX', b2b: false, kind: 'consulting' }, { verdict: 'none', rate: 0 }],
  ['DE→FI B2C digital: Finnish 25.5 % via OSS', { seller: 'DE', client: 'FI', b2b: false, kind: 'digital' }, { verdict: 'charge', rate: 25.5, rateCountry: 'FI', oss: 'union' }],
  ['DE→FI B2C digital under €10k: German 19 %', { seller: 'DE', client: 'FI', b2b: false, kind: 'digital', under10k: true }, { verdict: 'charge', rate: 19, rateCountry: 'DE', oss: null }],
  ['DE→GB B2C digital: UK 20 %, register', { seller: 'DE', client: 'GB', b2b: false, kind: 'digital' }, { verdict: 'charge', rate: 20, rateCountry: 'GB' }],
  ['DE→US B2C digital: no EU VAT', { seller: 'DE', client: 'XX', b2b: false, kind: 'digital' }, { verdict: 'none' }],
  ['DE→US B2C other service: German 19 %', { seller: 'DE', client: 'XX', b2b: false, kind: 'other' }, { verdict: 'charge', rate: 19 }],
  ['DE Kleinunternehmer domestic: § 19, no VAT', { seller: 'DE', client: 'DE', b2b: false, kind: 'other', small: true }, { verdict: 'none', rate: 0 }],
  ['DE Kleinunternehmer → FR B2B: reverse charge stays', { seller: 'DE', client: 'FR', kind: 'consulting', small: true }, { verdict: 'reverse' }],
  ['FR→DE B2B: reverse charge', { seller: 'FR', client: 'DE', kind: 'consulting' }, { verdict: 'reverse', vatIdCheck: 'vies' }],
  ['NL→NL B2C: Dutch 21 %', { seller: 'NL', client: 'NL', b2b: false, kind: 'other' }, { verdict: 'charge', rate: 21, rateCountry: 'NL' }],
  ['HU→IE B2C digital: Irish 23 %', { seller: 'HU', client: 'IE', b2b: false, kind: 'digital' }, { verdict: 'charge', rate: 23, rateCountry: 'IE' }],
  ['GB→GB B2B: UK 20 %', { seller: 'GB', client: 'GB', kind: 'consulting' }, { verdict: 'charge', rate: 20, rateCountry: 'GB' }],
  ['GB→DE B2B: outside scope, reverse charge', { seller: 'GB', client: 'DE', kind: 'consulting' }, { verdict: 'none', reverseCharge: true, vatIdCheck: 'vies' }],
  ['GB→US B2B: outside scope', { seller: 'GB', client: 'XX', kind: 'consulting' }, { verdict: 'none', reverseCharge: false, vatIdCheck: 'proof' }],
  ['GB→FR B2C consulting: outside scope (para 16)', { seller: 'GB', client: 'FR', b2b: false, kind: 'consulting' }, { verdict: 'none' }],
  ['GB→FR B2C other: UK 20 %', { seller: 'GB', client: 'FR', b2b: false, kind: 'other' }, { verdict: 'charge', rate: 20, rateCountry: 'GB' }],
  ['GB→ES B2C digital: Spanish 21 %, non-Union OSS', { seller: 'GB', client: 'ES', b2b: false, kind: 'digital' }, { verdict: 'charge', rate: 21, rateCountry: 'ES', oss: 'non-union' }],
  ['GB→US B2C digital: outside UK scope', { seller: 'GB', client: 'XX', b2b: false, kind: 'digital' }, { verdict: 'none' }],
  ['GB not registered, domestic: no VAT', { seller: 'GB', client: 'GB', b2b: false, kind: 'other', small: true }, { verdict: 'none', rate: 0 }],
  ['DE→IT B2B goods: exempt intra-EU supply', { seller: 'DE', client: 'IT', kind: 'goods' }, { verdict: 'zero', vatIdCheck: 'vies', bothIds: true }],
  ['DE→IT B2C goods: Italian 22 % via OSS', { seller: 'DE', client: 'IT', b2b: false, kind: 'goods' }, { verdict: 'charge', rate: 22, rateCountry: 'IT', oss: 'union' }],
  ['DE→US goods: exempt export', { seller: 'DE', client: 'XX', kind: 'goods' }, { verdict: 'zero', rate: 0 }],
  ['GB→DE goods: zero-rated export', { seller: 'GB', client: 'DE', b2b: false, kind: 'goods' }, { verdict: 'zero', rate: 0 }],
  ['Special case: ask a Steuerberater', { seller: 'DE', client: 'FR', kind: 'special' }, { verdict: 'check', rate: null }],
];

export function selfTest() {
  const failed = [];
  for (const [name, input, exp] of CASES) {
    const got = decide(input);
    for (const [k, v] of Object.entries(exp)) if (got[k] !== v) failed.push(`${name}: ${k} = ${JSON.stringify(got[k])}, expected ${JSON.stringify(v)}`);
    if (got.verdict !== 'check' && !got.note) failed.push(`${name}: no invoice note`);
    for (const k of got.refs) if (!SOURCES[k]) failed.push(`${name}: unknown source ${k}`);
  }
  return { total: CASES.length, passed: CASES.length - new Set(failed.map(f => f.split(':')[0])).size, failed };
}
