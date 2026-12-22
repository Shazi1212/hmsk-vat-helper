# VAT Helper

Freelancers who sell across borders never know whether to put VAT on the invoice and what to write instead; this tool answers it for sellers in Germany, the UK and the EU and gives the exact invoice note in German and English.

**Use it online:** [hmsk.life/tools/vat-helper](https://hmsk.life/tools/vat-helper/) (runs in your browser, nothing is sent anywhere).

[![VAT Helper: screenshot](https://hmsk.life/assets/images/tools/vat-helper.png)](https://hmsk.life/tools/vat-helper/)

## What it does

- Input: seller country (Germany, UK, any other EU country), client country (EU, UK, rest of the world), business or private client, what you sell (consulting/IT services, automated digital services, other services, goods, special cases).
- Output: charge VAT or not, which rate (standard rates of all 27 EU countries and the UK), reverse charge yes/no, the invoice note in German and English, whether to check the client's VAT ID (VIES, HMRC, BZSt qualified check) and what else to do (Zusammenfassende Meldung, OSS, export proof).
- Rules: EU VAT Directive 2006/112/EC (Art. 44, 45, 58, 59, 59c, 138, 146, 196, 226), UStG (§ 3a, § 13b, § 14a, § 18a, § 19), HMRC VAT Notices 741A and 703. Every result lists its sources.
- Special cases (property, events, transport, catering, vehicle hire, intermediaries), goods with extra rules and registrations abroad return "ask a Steuerberater" instead of a guess.
- Kleinunternehmer (§ 19 UStG) and UK sellers below the £90,000 threshold.
- English and German, choices saved in your browser and in the URL (share link), copy buttons for the invoice note.
- A self-test runs every rule in the browser and shows the result on the page.

Rules and rates as of 19 October 2026. Not tax advice.

## Quick start

No build step, no dependencies. Serve `public/` with any static web server:

```sh
python3 -m http.server 8080 --directory public
# open http://localhost:8080/
```

(ES modules do not load from `file://`, so a server is needed.)

Run the tests (Node.js 20+):

```sh
node --test tests/
```

The tests run the self-test cases (one per rule branch), check the standard rates, and run all 32,480 input combinations to make sure every answer has a verdict, an invoice note in both languages and known sources.

## Files

| File | What |
|---|---|
| `public/rules.js` | rates, thresholds, sources and the decision rules; pure, no DOM; self-test cases |
| `public/i18n.js` | English and German texts |
| `public/app.js`, `index.html`, `app.css` | the UI |

To self-host, set `LINK_BASE` in `public/rules.js` if the top-strip links should point somewhere other than hmsk.life. Fonts (Newsreader, Public Sans; SIL Open Font License) are in `public/fonts/`; the shared hmsk.life look is in `public/letterpress.css`.

## Updating

Change the rates or thresholds in `public/rules.js`, update `AS_OF`, adjust the expected values in `CASES` and `tests/rules.test.js`, run the tests.

## License

MIT, see [LICENSE](LICENSE).
