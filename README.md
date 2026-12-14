# Citation Notice Desk

A GenLayer web app for librarians, researchers, and editors. Verify whether a particular update notice points to a particular scholarly DOI, preserve an on-chain audit trail, and surface disagreement rather than hiding it.

- Enter the cited DOI and notice DOI. The browser calls the contract through genlayer-js. Read finalized and historical receipts without a wallet.
- For a fresh audit, review the test fee and approve the write in your Studio Dev wallet. The contract verifies that both DOI records resolve at Crossref and examines the notice's explicit `update-to` entries.
- GenLayer validators independently retrieve both records and recompute the whole decision. A valid no-link result differs from unknown type, mixed types, or an unavailable registry. Duplicated rows and unrelated record changes do not create revisions; new material results are stored without deleting old ones.

## Why it matters

On the tested Crossref record, retraction notice `10.1038/s41586-022-05294-9` points to work `10.1038/s41586-020-2801-z` with both `retraction` and `correction` labels. The app reports **multiple types, review required**, preserving the publisher and Retraction Watch metadata source labels instead of inventing a single verdict. A distinct publisher correction notice `10.1038/s41586-020-2955-8` explicitly labels the same work as `correction`. The unrelated work `10.1038/nature05587` is not linked by the retraction notice.

These are observations on Crossref, not an assessment of any scientific result. Crossref serves both source labels, so the labels do not imply independent validators retrieved two separate publishers. A no-link result only concerns the queried notice, not the overall status of a publication. An unavailable registry, malformed response, or changed DOI identity rolls back rather than asserting a negative result. This bounded implementation rejects DOI URL wrappers and unsupported characters. The public app can be pinned to a known deployment, while the local preview accepts a contract address.

## Reviewer walkthrough

1. Open the [live demo](https://mieayam9.github.io/citation-notice-desk/), choose **Mixed labels**, then **Read finalized audit**. No wallet is required. Expect correction (Retraction Watch) and retraction (publisher and Retraction Watch), with manual review required.
2. Choose **Wrong work** and read again. Expect no explicit link for this particular notice and DOI, not an all-clear for the work.
3. Use **Read revision** with revision `1` for the historical receipt. If Studio Dev has reset, choose **View archived sample** for a labeled capture rather than a live read.

### Finalized Studio Dev evidence (14 December 2026)

Studio Dev chain ID: **61997**. [Contract and transaction history](https://explorer-studio-dev.genlayer.com/address/0x6F517c2d8BDC706918D1c5C40CaaB740AFc40Ba8).
[Finalized deployment](https://explorer-studio-dev.genlayer.com/tx/0x3d063b44a33f6c60c5c86211c8e134aa8e2c00a89d8fefaa0f462d9949dcf1aa).

| Example | Work DOI | Notice DOI | Finalized outcome |
| --- | --- | --- | --- |
| Mixed labels | `10.1038/s41586-020-2801-z` | `10.1038/s41586-022-05294-9` | [Accepted, revision 1](https://explorer-studio-dev.genlayer.com/tx/0x4cb36c70bda004e2e67538f845652fa2c0f70c8439a1ed8602ce57eef0f45ee3); `multiple_types_review_required` |
| Wrong work | `10.1038/nature05587` | `10.1038/s41586-022-05294-9` | [Accepted, revision 1](https://explorer-studio-dev.genlayer.com/tx/0x1e50b10bc17a42a2e22a82e6e2182d4c17046723b57936e5536a86ab1e2c187e); `no_link_in_this_notice` |

The two records are also captured in [web/evidence.js](web/evidence.js). **Clear correction** is a local replay example, not one of the two archived on-chain tests. Studio Dev can reset; the static demo and archive do not imply the old chain state will always be available.

## Run and test

```sh
npm ci
npm test
npm run dev
VITE_CONTRACT_ADDRESS=0x6F517c2d8BDC706918D1c5C40CaaB740AFc40Ba8 npm run build
python3.12 -m pip install -r requirements.txt
GENVM_VERSION=v0.6.0-rc19 python -m pytest -q
```

For live replay, download Crossref responses for the four example DOIs into `/tmp/citation-<DOI suffix>.json` and set `CITATION_CAPTURE=/tmp/citation-` with the test command. See the [Crossref Retraction Watch guide](https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/).

Deploy `contracts/citation_notice_desk.py` to Studio Dev with no constructor arguments. In local preview use `?contract=0x…`. The public frontend pins the deployment address. Studio Dev fees are test GEN; the app neither holds nor pays real funds.
