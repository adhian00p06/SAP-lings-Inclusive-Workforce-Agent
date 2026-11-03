# SAP-lings Talent Hub: all four agents

**SAP Hackfest Bangalore 2026 · Team SAP-lings · Round 2 working model**

This prototype runs all four agents from your Round 1 deck. They work together and pass one shared **Talent Passport** (a person's skill profile) between them.

```
  ① Skills Discovery  →  ② Learning Pathway  →  ③ Inclusive Matching  →  ④ Operational Readiness
  "find hidden skills"   "shortest road to job"   "fair, and proves it"     "rupee value of fairness"
```

---

## 1. What each agent does (and what's new)

| Agent | What it does | Its novel feature | Code |
|---|---|---|---|
| ① **Skills Discovery** | Reads any CV text, hides personal details, and builds a Talent Passport. Every skill comes with its proof and a confidence level | **Life-to-work translator:** "volunteered as treasurer" becomes *Bookkeeping* and *Stakeholder Management*. **Proof over claims:** a skill shown in a project counts more than "familiar with" | `srv/agents/skills-discovery.js`, `srv/lib/lifeskills.js`, `srv/lib/skills.js` |
| ③ **Inclusive Matching** | Scores the passport against the job using skills only. The recruiter sees an alias, never a name | **Fairness receipt:** re-scores the same CV with 6 different backgrounds (IIT, no degree, career break, age 52 woman…) and proves the score doesn't move | `srv/agents/inclusive-matching.js` |
| ② **Learning Pathway** | Plans courses for missing skills, respecting the person's hours per week, phone-only learning and language | **What-if score booster:** "learn React (10 h): 56 → 81, shortlisted". **Auto re-apply:** finishing a course updates the passport, re-scores every application and notifies the candidate | `srv/agents/learning-pathway.js` |
| ④ **Operational Readiness** | Joins hiring results with (sample) S/4HANA project data | **Cost of bias:** money lost while a role stays empty because old filters (degree, top college, no gaps) would have rejected every qualified person. **Hire now vs wait** | `srv/agents/operational-readiness.js` |
| Extras | **Settings** that HR can change without code · **Job-ad checker** that finds biased wording · **Agent activity log** | | `srv/lib/settings.js`, `srv/lib/jobad.js`, `srv/lib/bus.js` |

The **orchestrator** (`srv/pipeline.js`) passes the baton between agents. Every hand-off is written to the *Agent activity* log through `srv/lib/bus.js`. In production that one file is where you'd plug in **SAP Event Mesh**.

---

## 2. Set it up in BAS

Use the same **Full Stack Cloud Application** dev space as before.

1. **Stop the old app.** Click into the terminal where `cds watch` is running and press **Ctrl + C**.
2. **Upload** `saplings-talent-hub.zip` into `projects`. Drag it into the Explorer, or right-click → Upload.
3. **Unzip and run.** Paste each line into the terminal (Ctrl + Shift + V):
   ```bash
   cd ~/projects
   unzip saplings-talent-hub.zip -d talent-hub
   cd talent-hub
   npm install
   npm test
   cds watch
   ```
   `npm test` should show **15 passing**. Then `cds watch` prints one line per agent for each of the 8 sample applications, ending with:
   `Processed 8 pending application(s) through Agents ① ③ ②`
4. **Open the app.** Click *Open in a New Tab* on the pop-up (or use the **Ports** tab → 4004).

---

## 3. The apps and logins

Open port 4004 and you land on the **home page**. It has three cards: *I'm a candidate*, *I'm a recruiter*, *I'm a leader or in HR*. Every screen has a **Home** button to get back.

| Card | App | Login |
|---|---|---|
| I'm a candidate | **Talent Hub**: apply, then see your skills, what recruiters see, the fairness check and your learning plan | none |
| I'm a recruiter | **Recruiter dashboard** (Fiori elements): anonymised ranking, shortlist, reveal identity | `recruiter` / `recruiter` |
| I'm a leader or in HR | **Control Centre**: business impact (Agent 4), hiring rules, job-ad checker, activity log | `leader` / `leader` |
| — | `/admin/...`: raw data and audit log | `hradmin` / `hradmin` |

Switching user? Use an **incognito window**.

---

## 4. Demo script (about 6 minutes)

**A. Home page (20 sec)**
Read the four "How it works" steps aloud. That's your whole pitch in one screen.

**B. Talent Hub: Priya (Agents 1 and 3)**
1. Click **I'm a candidate → Apply**, then **Use Priya** and **Submit application**.
2. The result shows **"Great match: above the shortlist mark"** and **95/100**, with four tiles summarising what the agents did. Each tile opens its tab.
3. **Your skills:** every skill shows how it's proven (*Built it*, *Certificate*, **Life experience**…). Say: *"Her career break isn't a blank. Volunteering as a treasurer became Bookkeeping and Stakeholder Management. We credit what she did, never who she is."*
4. **What recruiters see:** her original CV on the left, the recruiter's version on the right, with the hidden items listed underneath.
5. **Fairness check:** six "pretend" backgrounds, all showing **No change**.

**C. Talent Hub: Kabir (Agent 2)**
6. Click **Start again → Use Kabir → Submit application**. He's **14 points away from the shortlist**.
7. **Learning plan:** "2 short courses (14 h) → score 56 → 81: shortlisted". The two **Fastest route** rows are the plan.
8. Click **I finished this** on both. A pop-up says **"You're on the shortlist"**.
9. **Behind the scenes:** every hand-off between agents, in plain words.

**D. Control Centre (Agent 4)**
10. Go **Home → I'm a leader or in HR → Open** and log in as `leader`. **Business impact** shows the delay cost avoided (≈ ₹45 lakh on the sample data), extra qualified people, and one card per project.
11. In **"Try it"**, switch **Top-tier college only** off. The numbers update instantly. Ask the jury: *"Which of these filters actually predicts performance?"*
12. **Hiring rules:** plain-language switches for what recruiters can't see, plus the shortlist mark. Click **Save and re-check all applications**.
13. **Job-ad checker:** click **Check wording**. The sample ad scores 0/100 with 10 problems found. Click **Use it** to swap in the fairer version, and it re-checks.

**E. Recruiter dashboard**
14. **Home → I'm a recruiter → Review** and log in as `recruiter`. Show the **Fairness receipt** column, open a row, then **Shortlist → Reveal identity**.

---

## 5. Where to customise (no deep coding needed)

| To change… | Edit |
|---|---|
| Thresholds, related-skill credit, masking switches, Agent ④ assumptions | Control Centre → **Settings** (stored in the `Settings` table) |
| Skills and their alternative names | `db/data/sap.lings.matching-SkillTaxonomy.csv` |
| Jobs and the skills each needs | `…-Jobs.csv` and `…-JobSkills.csv` (weight 1–3, mustHave true/false) |
| Course catalogue | `…-Courses.csv` (hours, format, mobileFriendly, language, cost) |
| Projects for Agent ④ | `…-Projects.csv` (value per day in ₹, share of the project blocked) |
| Life-to-work rules | `srv/lib/lifeskills.js` → `RULES` |
| How evidence is graded (project vs claim) | `srv/lib/skills.js` → `SOURCES` |
| Fairness-receipt backgrounds | `srv/agents/inclusive-matching.js` → `VARIANTS` |
| Biased job-ad phrases | `srv/lib/jobad.js` → `CHECKS` |
| AI prompt (when SAP GenAI Hub is on) | `srv/lib/genai.js` → `SYSTEM_PROMPT` |

After editing a CSV, `cds watch` restarts by itself and re-runs every agent.

**Note:** the course titles and project values are **sample data** for the demo. In a real rollout they would come from SuccessFactors Learning and S/4HANA (through Datasphere).

---

## 6. Optional: SAP Generative AI Hub

This works exactly as before. Put your SAP AI Core service key in a `.env` file (see `.env.example`) and restart. Agent ① then also uses the LLM (with SAP Data Privacy Integration masking) to find skills that are phrased unusually, including life-experience skills. If the AI call fails, the offline rules take over automatically.

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `npm install` fails with "package.json not found" | You're in the wrong folder: `cd ~/projects/talent-hub` |
| Terminal shows `>` and ignores you | You typed a backtick; press **Ctrl + C** |
| Control Centre says "Please log in…" | Open `/control/Settings` in a new tab, log in as `leader`, then refresh |
| Home page is blank | Hard-refresh (Ctrl + Shift + R); it needs internet access to load SAPUI5 |
| Numbers look different from this guide | Restarting `cds watch` resets the in-memory data; every new submission adds to it |
| Port already in use | `cds watch --port 4005` |
