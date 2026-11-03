using {sap.lings.matching as db} from '../db/schema';

// ═════════════════════════════════════════════════════════════
// 1) TALENT HUB – the candidate's side. Open to anyone.
//    Agent ① builds the passport, ③ scores it fairly, ② plans learning.
// ═════════════════════════════════════════════════════════════
service IntakeService @(path: '/intake', impl: 'srv/intake-service.js') {
  @readonly
  entity OpenJobs as
    projection on db.Jobs {
      ID,
      title,
      department,
      description
    };

  type PassportItem {
    skill      : String;
    source     : String;
    confidence : Decimal;
    evidence   : String;
  }

  type FairnessItem {
    variant : String;
    score   : Integer;
    delta   : Integer;
  }

  type StepItem {
    stepID           : UUID;
    stepNo           : Integer;
    skill            : String;
    course           : String;
    provider         : String;
    format           : String;
    language         : String;
    cost             : String;
    hours            : Integer;
    scoreAfterStep   : Integer;
    reachesShortlist : Boolean;
    inMinimumPath    : Boolean;
    status           : String;
  }

  type EventItem {
    agent   : String;
    event   : String;
    details : String;
  }

  type Journey {
    applicationID      : UUID;
    alias              : String;
    jobTitle           : String;
    status             : String;
    // ① passport
    passport           : many PassportItem;
    // ③ what the recruiter sees
    maskedSummary      : LargeString;
    relevantExpYears   : Decimal;
    matchScore         : Integer;
    shortlistThreshold : Integer;
    mustHaveCoverage   : String;
    matchExplanation   : String;
    biasShield         : String;
    piiRemovedCount    : Integer;
    maskingEngine      : String;
    fairnessStatus     : String;
    fairnessSummary    : String;
    fairness           : many FairnessItem;
    // ② learning path
    pathwayHeadline    : String;
    pathway            : many StepItem;
    // ③ better fit: same skills, another open job they already qualify for
    betterJobID        : UUID;
    betterJobTitle     : String;
    betterJobScore     : Integer;
    betterJobReason    : String;
    betterJobAppliedID : UUID;
    // cross-cutting
    notifications      : many String;
    events             : many EventItem;
  }

  action   submitApplication(fullName : String,
                             email : String,
                             phone : String,
                             age : Integer,
                             gender : String,
                             city : String,
                             college : String,
                             highestDegree : String,
                             careerGapMonths : Integer,
                             hoursPerWeek : Integer,
                             mobileOnly : Boolean,
                             preferredLanguage : String,
                             jobID : UUID,
                             resumeText : LargeString) returns Journey;

  function getJourney(applicationID : UUID)                    returns Journey;
  // apply the same CV to the better-fit job (no re-typing)
  action   applyToJob(applicationID : UUID, jobID : UUID)      returns Journey;
  // candidate finished a course → passport, scores and plan update
  action   completeStep(stepID : UUID)                         returns Journey;

  action   previewMasking(fullName : String, text : LargeString) returns {
    maskedText : LargeString;
    removed    : array of {
      category : String;
      count    : Integer;
    };
  };
}

// ═════════════════════════════════════════════════════════════
// 2) RECRUITER – anonymised dashboard (Agent ③).
//    No Candidates entity, no name/age/gender/city/college/degree/gap.
// ═════════════════════════════════════════════════════════════
service RecruiterService @(path: '/recruiter', requires: 'Recruiter', impl: 'srv/recruiter-service.js') {
  @readonly
  entity Jobs              as projection on db.Jobs;

  @readonly
  entity JobSkills         as projection on db.JobSkills;

  @readonly
  entity Applications      as
    projection on db.Applications {
      ID,
      alias,
      job,
      job.title as jobTitle : String(120),
      status,
      maskedSummary,
      relevantExpYears,
      matchScore,
      scoreCriticality,
      mustHaveCoverage,
      matchExplanation,
      missingSkills,
      biasShield,
      piiRemovedCount,
      maskingEngine,
      fairnessStatus,
      fairnessSummary,
      case fairnessStatus when 'PASSED' then 3 else 1 end as fairnessCriticality : Integer,
      skills,
      fairnessChecks,
      pathway,
      createdAt
    }
    actions {
      action shortlist()         returns Applications;
      action rejectApplication() returns Applications;
      action revealIdentity()    returns String;
    };

  @readonly
  entity ApplicationSkills as projection on db.ApplicationSkills;

  @readonly
  entity FairnessChecks    as projection on db.FairnessChecks;

  @readonly
  entity PathwaySteps      as
    projection on db.PathwaySteps {
      *,
      course.title    as courseTitle : String(160),
      course.provider as provider    : String(80)
    };

  action rematchJob(jobID : UUID) returns Integer;
}

// ═════════════════════════════════════════════════════════════
// 3) CONTROL CENTRE – leadership & HR (Agent ④ + Config & Policy)
// ═════════════════════════════════════════════════════════════
service ControlService @(path: '/control', requires: ['Leadership', 'HRAdmin'], impl: 'srv/control-service.js') {
  entity Settings as projection on db.Settings;

  @readonly
  entity Projects as
    projection on db.Projects {
      *,
      job.title as role : String(120)
    };

  @readonly
  entity AgentEvents as projection on db.AgentEvents order by createdAt desc;

  type ReadinessRow {
    project              : String;
    sponsor              : String;
    role                 : String;
    valuePerDay          : Integer;
    blockedShare         : Decimal;
    applicants           : Integer;
    qualifiedBlind       : Integer;
    qualifiedTraditional : Integer;
    poolWidenedBy        : Integer;
    bestCandidate        : String;
    bestScore            : Integer;
    costOfBias           : Integer;
    hireNowCost          : Integer;
    waitCost             : Integer;
    saving               : Integer;
    rampDays             : Integer;
    risk                 : String;
    insight              : String;
  }

  function readiness() returns {
    rows   : many ReadinessRow;
    totals : {
      costOfBiasAvoided : Integer;
      poolWidenedBy     : Integer;
      rolesAtRisk       : Integer;
      hireNowSaving     : Integer;
    };
  };

  // apply new Settings to every application (masking, scoring, pathways)
  action   applySettings() returns Integer;

  action   checkJobAd(text : LargeString) returns {
    inclusivityScore : Integer;
    fairerVersion    : LargeString;
    issues           : many {
      phrase     : String;
      category   : String;
      suggestion : String;
    };
  };
}

// ═════════════════════════════════════════════════════════════
// 4) HR ADMIN – data owner / auditor
// ═════════════════════════════════════════════════════════════
service AdminService @(path: '/admin', requires: 'HRAdmin') {
  entity Candidates     as projection on db.Candidates;
  entity PassportSkills as projection on db.PassportSkills;
  entity Applications   as projection on db.Applications;
  entity Jobs           as projection on db.Jobs;
  entity JobSkills      as projection on db.JobSkills;
  entity Courses        as projection on db.Courses;
  entity Projects       as projection on db.Projects;
  entity SkillTaxonomy  as projection on db.SkillTaxonomy;
  entity Notifications  as projection on db.Notifications;

  @readonly
  entity AuditLog       as projection on db.AuditLog;

  @readonly
  entity AgentEvents    as projection on db.AgentEvents;
}
