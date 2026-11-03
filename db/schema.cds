namespace sap.lings.matching;

using {
  cuid,
  managed
} from '@sap/cds/common';

// ═════════════════════════════════════════════════════════════
//  SAP-lings Talent Hub – one data model shared by all 4 agents.
//  The Talent Passport (PassportSkills) is the "baton" they pass.
// ═════════════════════════════════════════════════════════════

// ── Jobs (would come from SuccessFactors Recruiting) ─────────
entity Jobs : cuid, managed {
  title       : String(120);
  department  : String(80);
  description : String(1000);
  skills      : Composition of many JobSkills
                  on skills.job = $self;
}

entity JobSkills : cuid {
  job      : Association to Jobs;
  skill    : String(60);
  weight   : Integer default 1; // 1 = nice to have … 3 = core
  mustHave : Boolean default false;
}

// ── RESTRICTED: raw candidate data (PII + pedigree) ──────────
// Only HR admin can read it. Agent 4 uses it server-side for
// aggregate "what would traditional filters have done" maths.
entity Candidates : cuid, managed {
  fullName          : String(120);
  email             : String(120);
  phone             : String(30);
  age               : Integer;
  gender            : String(20);
  city              : String(60);
  college           : String(160);
  highestDegree     : String(60);
  careerGapMonths   : Integer;
  resumeText        : LargeString;
  // learning constraints the candidate chooses (Agent 2)
  hoursPerWeek      : Integer default 6;
  mobileOnly        : Boolean default false;
  preferredLanguage : String(20) default 'English';
  passport          : Composition of many PassportSkills
                        on passport.candidate = $self;
}

// ── ① TALENT PASSPORT – owned by the candidate ───────────────
type EvidenceSource : String(20) enum {
  Project;
  Work;
  Certificate;
  Course; // learned through Agent 2
  LifeExperience;
  Claimed;
}

entity PassportSkills : cuid, managed {
  candidate  : Association to Candidates;
  skill      : String(60);
  family     : String(40);
  source     : EvidenceSource;
  confidence : Decimal(3, 2); // 0.40 claimed … 0.95 proven by project
  evidence   : String(300); // masked text or a neutral label – never raw PII
}

// ── ③ Applications (pedigree-free agent output) ──────────────
type ApplicationStatus : String(12) enum {
  RECEIVED;
  MASKED;
  SHORTLISTED;
  REJECTED;
  REVEALED;
}

entity Applications : cuid, managed {
  candidate        : Association to Candidates;
  job              : Association to Jobs;
  status           : ApplicationStatus default 'RECEIVED';
  alias            : String(20);
  maskedSummary    : LargeString;
  relevantExpYears : Decimal(4, 1);
  matchScore       : Integer;
  scoreCriticality : Integer;
  mustHaveCoverage : String(10);
  matchExplanation : String(1000);
  missingSkills    : String(500);
  biasShield       : String(500);
  piiRemovedCount  : Integer;
  maskingEngine    : String(60);
  fairnessStatus   : String(10); // PASSED / FAILED
  fairnessSummary  : String(300);
  skills           : Composition of many ApplicationSkills
                       on skills.application = $self;
  fairnessChecks   : Composition of many FairnessChecks
                       on fairnessChecks.application = $self;
  pathway          : Composition of many PathwaySteps
                       on pathway.application = $self;
}

entity ApplicationSkills : cuid {
  application : Association to Applications;
  skill       : String(60);
  source      : EvidenceSource;
  confidence  : Decimal(3, 2);
  evidence    : String(300);
  matchesJob  : Boolean;
}

// Fairness receipt: same CV, different backgrounds → same score?
entity FairnessChecks : cuid {
  application : Association to Applications;
  variant     : String(80);
  score       : Integer;
  delta       : Integer;
}

// ── ② Learning pathway ──────────────────────────────────────
entity Courses : cuid {
  title          : String(160);
  provider       : String(80);
  skill          : String(60);
  hours          : Integer;
  format         : String(20); // Video / Text / Hands-on
  mobileFriendly : Boolean;
  language       : String(20);
  cost           : String(20); // Free / Paid
}

type StepStatus : String(10) enum {
  PLANNED;
  DONE;
}

entity PathwaySteps : cuid {
  application      : Association to Applications;
  stepNo           : Integer;
  course           : Association to Courses;
  skill            : String(60);
  hours            : Integer;
  scoreAfterStep   : Integer;
  reachesShortlist : Boolean; // the step that crosses the line
  inMinimumPath    : Boolean; // part of the shortest road to shortlist
  status           : StepStatus default 'PLANNED';
}

// ── ④ Operational readiness (would come from S/4HANA / Datasphere) ──
entity Projects : cuid {
  name         : String(120);
  job          : Association to Jobs; // role the project is waiting for
  valuePerDay  : Integer; // ₹ of project value delivered per day
  blockedShare : Decimal(3, 2); // share of the project blocked by the vacancy
  sponsor      : String(80);
}

// ── Config & Policy (one row, editable by HR / leadership) ──
entity Settings {
  key ID                     : Integer;
      shortlistThreshold     : Integer default 70;
      amberThreshold         : Integer default 45;
      relatedSkillCredit     : Decimal(3, 2) default 0.5;
      useEvidenceStrength    : Boolean default true;
      // which identity / pedigree categories the masking layer hides
      hideNameContact        : Boolean default true;
      hideAgeFamily          : Boolean default true;
      hideGender             : Boolean default true;
      hideLocation           : Boolean default true;
      hideInstitution        : Boolean default true;
      hideCredentials        : Boolean default true;
      hideDatesAndGaps       : Boolean default true;
      // Agent 4 assumptions
      traditionalRequiresDegree : Boolean default true;
      traditionalTopTierOnly : Boolean default true;
      traditionalMaxGapMonths: Integer default 12;
      extraDaysIfFiltered    : Integer default 45;
      rampUpProductivity     : Decimal(3, 2) default 0.5;
      topTierPattern         : String(200) default 'IIT|NIT|IIIT|BITS|IIM';
}

// ── Cross-cutting ────────────────────────────────────────────
entity AgentEvents : cuid, managed { // what Event Mesh would carry
  agent       : String(30);
  event       : String(40);
  application : Association to Applications;
  details     : String(500);
}

entity Notifications : cuid, managed {
  candidate : Association to Candidates;
  message   : String(300);
}

entity AuditLog : cuid, managed {
  application : Association to Applications;
  action      : String(30);
  details     : String(500);
}

entity SkillTaxonomy {
  key skill    : String(60);
      family   : String(40);
      synonyms : String(400);
}
