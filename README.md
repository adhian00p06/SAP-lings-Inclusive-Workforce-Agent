# SAP-lings Talent Hub

Four cooperating agents for skills-first, bias-free hiring, built on SAP CAP, Fiori / SAPUI5 and (optionally) SAP Generative AI Hub.

① Skills Discovery → ② Learning Pathway → ③ Inclusive Matching → ④ Operational Readiness

```bash
npm install
npm test      # 15 tests
cds watch     # http://localhost:4004
```

See **GUIDE.md** for setup in SAP Business Application Studio, logins, the demo script and where to customise.

## Run it from GitHub (no install)

1. On the repository page click **Code → Codespaces → Create codespace on main**.
2. Wait for setup to finish (it runs `npm install` for you).
3. In the terminal run `npm run watch`.
4. Click **Open in Browser** on the pop-up for port 4004 (or the **Ports** tab).

## Run it in SAP Business Application Studio

```bash
cd ~/projects
git clone <your repository URL> talent-hub
cd talent-hub
npm install
npm run watch
```
