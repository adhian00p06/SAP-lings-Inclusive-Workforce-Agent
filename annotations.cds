using RecruiterService as service from '../../srv/services';

// ─────────────────────────────────────────────────────────────
// Anonymised dashboard (Fiori elements List Report + Object Page)
// Every field shown here is pedigree-free by construction.
// ─────────────────────────────────────────────────────────────
annotate service.Applications with @(
  UI.HeaderInfo          : {
    TypeName      : 'Anonymised application',
    TypeNamePlural: 'Anonymised applications',
    Title         : {Value: alias},
    Description   : {Value: jobTitle}
  },
  UI.SelectionFields     : [
    job_ID,
    status
  ],
  UI.PresentationVariant : {
    SortOrder     : [{
      Property  : matchScore,
      Descending: true
    }],
    Visualizations: ['@UI.LineItem']
  },
  UI.LineItem            : [
    {
      $Type : 'UI.DataFieldForAction',
      Action: 'RecruiterService.shortlist',
      Label : 'Shortlist'
    },
    {
      $Type : 'UI.DataFieldForAction',
      Action: 'RecruiterService.rejectApplication',
      Label : 'Reject'
    },
    {
      Value: alias,
      Label: 'Candidate'
    },
    {
      Value: jobTitle,
      Label: 'Role'
    },
    {
      $Type : 'UI.DataFieldForAnnotation',
      Target: '@UI.DataPoint#score',
      Label : 'Skills match'
    },
    {
      Value: mustHaveCoverage,
      Label: 'Must-haves met'
    },
    {
      Value: relevantExpYears,
      Label: 'Relevant exp. (yrs)'
    },
    {
      Value: status,
      Label: 'Status'
    },
    {
      Value: fairnessStatus,
      Label: 'Fairness receipt',
      Criticality: fairnessCriticality
    },
    {
      Value: piiRemovedCount,
      Label: 'Items hidden'
    }
  ],
  UI.DataPoint #score    : {
    Value        : matchScore,
    TargetValue  : 100,
    Title        : 'Skills match',
    Visualization: #Progress,
    Criticality  : scoreCriticality
  },
  UI.FieldGroup #Header  : {Data: [
    {
      Value: mustHaveCoverage,
      Label: 'Must-haves met'
    },
    {
      Value: status,
      Label: 'Status'
    },
    {
      Value: maskingEngine,
      Label: 'Masking engine'
    },
    {
      Value: fairnessSummary,
      Label: 'Fairness receipt'
    }
  ]},
  UI.HeaderFacets        : [
    {
      $Type : 'UI.ReferenceFacet',
      Target: '@UI.DataPoint#score'
    },
    {
      $Type : 'UI.ReferenceFacet',
      Target: '@UI.FieldGroup#Header'
    }
  ],
  UI.Identification      : [
    {
      $Type : 'UI.DataFieldForAction',
      Action: 'RecruiterService.shortlist',
      Label : 'Shortlist'
    },
    {
      $Type : 'UI.DataFieldForAction',
      Action: 'RecruiterService.rejectApplication',
      Label : 'Reject'
    },
    {
      $Type : 'UI.DataFieldForAction',
      Action: 'RecruiterService.revealIdentity',
      Label : 'Reveal identity'
    }
  ],
  UI.FieldGroup #Why     : {Data: [
    {
      Value: matchExplanation,
      Label: 'Why this score'
    },
    {
      Value: missingSkills,
      Label: 'Hand-off to Learning Pathway Agent'
    }
  ]},
  UI.FieldGroup #Profile : {Data: [
    {
      Value: maskedSummary,
      Label: 'What they have done (masked)'
    },
    {
      Value: relevantExpYears,
      Label: 'Relevant experience in years (career breaks neither counted nor penalised)'
    }
  ]},
  UI.FieldGroup #Shield  : {Data: [
    {
      Value: biasShield,
      Label: 'Hidden from you'
    },
    {
      Value: piiRemovedCount,
      Label: 'Items hidden'
    },
    {
      Value: maskingEngine,
      Label: 'Masking engine'
    }
  ]},
  UI.Facets              : [
    {
      $Type : 'UI.ReferenceFacet',
      ID    : 'Why',
      Label : 'Why this score',
      Target: '@UI.FieldGroup#Why'
    },
    {
      $Type : 'UI.ReferenceFacet',
      ID    : 'Profile',
      Label : 'Masked profile',
      Target: '@UI.FieldGroup#Profile'
    },
    {
      $Type : 'UI.ReferenceFacet',
      ID    : 'Skills',
      Label : 'Skills & evidence',
      Target: 'skills/@UI.LineItem'
    },
    {
      $Type : 'UI.ReferenceFacet',
      ID    : 'Fairness',
      Label : 'Fairness receipt',
      Target: 'fairnessChecks/@UI.LineItem'
    },
    {
      $Type : 'UI.ReferenceFacet',
      ID    : 'Pathway',
      Label : 'Learning path (Agent 2)',
      Target: 'pathway/@UI.LineItem'
    },
    {
      $Type : 'UI.ReferenceFacet',
      ID    : 'Shield',
      Label : 'Bias Shield',
      Target: '@UI.FieldGroup#Shield'
    }
  ]
);

annotate service.Applications with {
  job           @(
    Common.Label          : 'Role',
    Common.Text           : jobTitle,
    Common.TextArrangement: #TextOnly,
    Common.ValueList      : {
      CollectionPath: 'Jobs',
      Parameters    : [
        {
          $Type            : 'Common.ValueListParameterInOut',
          LocalDataProperty: job_ID,
          ValueListProperty: 'ID'
        },
        {
          $Type            : 'Common.ValueListParameterDisplayOnly',
          ValueListProperty: 'title'
        }
      ]
    }
  );
  status        @Common.Label: 'Status';
  alias         @Common.Label: 'Candidate';
  matchScore    @Common.Label: 'Skills match';
  maskedSummary @UI.MultiLineText;
}

annotate service.Jobs with {
  ID @(
    Common.Text           : title,
    Common.TextArrangement: #TextOnly
  );
}

annotate service.ApplicationSkills with @(UI.LineItem: [
  {
    Value: skill,
    Label: 'Skill'
  },
  {
    Value: source,
    Label: 'Proven by'
  },
  {
    Value: confidence,
    Label: 'Confidence'
  },
  {
    Value: matchesJob,
    Label: 'Required for this role'
  },
  {
    Value: evidence,
    Label: 'Evidence (masked)'
  }
]);

annotate service.FairnessChecks with @(UI.LineItem: [
  {
    Value: variant,
    Label: 'Same CV, but the background says…'
  },
  {
    Value: score,
    Label: 'Score'
  },
  {
    Value: delta,
    Label: 'Change'
  }
]);

annotate service.PathwaySteps with @(
  UI.PresentationVariant: {SortOrder: [{Property: stepNo}]},
  UI.LineItem: [
    {
      Value: stepNo,
      Label: '#'
    },
    {
      Value: skill,
      Label: 'Skill'
    },
    {
      Value: courseTitle,
      Label: 'Course'
    },
    {
      Value: hours,
      Label: 'Hours'
    },
    {
      Value: scoreAfterStep,
      Label: 'Score after'
    },
    {
      Value: inMinimumPath,
      Label: 'Shortest road to shortlist'
    },
    {
      Value: status,
      Label: 'Status'
    }
  ]
);
