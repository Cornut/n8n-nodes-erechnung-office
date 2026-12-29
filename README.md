# n8n-nodes-erechnung-office

n8n community node for [eRechnung Office](https://erechnungoffice.de): create, check and convert German e-invoices (ZUGFeRD, XRechnung, EN 16931).

## Installation

n8n: **Settings → Community Nodes → Install**, package `n8n-nodes-erechnung-office`.

## Credentials

Create an API key on the website under **Konto → API Schlüssel** and enter it as *eRechnung Office API*. Seller data (company, VAT ID, bank account) is taken from the account, so fill it in there first.

## Operations

| Operation | Input | Output | Uses quota |
|---|---|---|---|
| Read | Word, Excel or PDF invoice (binary) | `fields`, `lines`, `totals`, `errors`, `warnings` | no |
| Create | `fields` and `lines`, optional layout file | binary `pdf` and `xml`, `id`, `warnings` | yes |
| Convert XML | invoice XML (binary) | binary `pdf` and `xml` | yes |
| Validate | XML or ZUGFeRD PDF (binary) | `valid`, `errors` and details | no |
| List | filters | one item per saved e-invoice | no |

Typical workflow: **Read → check `errors` and `warnings` → Create**. Recognition can be wrong: let a person check the values before the invoice is sent.

API reference: <https://erechnungoffice.de/api-dokumentation>

## Development

```
npm install
npm run lint
npm run build
npm run dev
```

## License

MIT
