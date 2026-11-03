// Home / launchpad – where every demo starts.
sap.ui.define(['sap/ui/core/mvc/XMLView', 'sap/ui/core/mvc/Controller'], function (XMLView, Controller) {
  'use strict'
  const view = `
<mvc:View xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m" xmlns:l="sap.ui.layout" xmlns:core="sap.ui.core" displayBlock="true">
  <ScrollContainer height="100%" vertical="true">
    <VBox class="hero">
      <Title text="Hire for skills, not pedigree." level="H1" wrapping="true" class="heroTitle" />
      <Text class="sapUiSmallMarginTop muted" text="SAP-lings Talent Hub · four AI agents on SAP BTP that find hidden skills, hide bias, plan learning and show the business value." />
    </VBox>
    <VBox class="wrap">
      <Title text="Who are you?" level="H3" class="sapUiSmallMarginBottom" />
      <l:Grid defaultSpan="XL4 L4 M12 S12" vSpacing="1" hSpacing="1">
        <VBox class="step roleCard">
          <HBox alignItems="Center" class="sapUiSmallMarginBottom">
            <core:Icon src="sap-icon://person-placeholder" size="1.75rem" class="roleIcon" />
            <Title text="I'm a candidate" level="H4" class="sapUiSmallMarginBegin" wrapping="true" />
          </HBox>
          <Text text="Apply once and see exactly what a recruiter sees: your skills, your score, a fairness check and the fastest way to get shortlisted." class="muted" />
          <HBox class="roleFoot" justifyContent="SpaceBetween" alignItems="Center">
            <Text text="No login needed" class="muted" />
            <Button text="Apply" type="Emphasized" press=".go" icon="sap-icon://navigation-right-arrow" iconFirst="false">
              <customData><core:CustomData key="url" value="talent-hub/webapp/index.html" /></customData>
            </Button>
          </HBox>
        </VBox>
        <VBox class="step roleCard">
          <HBox alignItems="Center" class="sapUiSmallMarginBottom">
            <core:Icon src="sap-icon://hide" size="1.75rem" class="roleIcon" />
            <Title text="I'm a recruiter" level="H4" class="sapUiSmallMarginBegin" wrapping="true" />
          </HBox>
          <Text text="Review candidates ranked by skills only. Names, ages and colleges stay hidden until you shortlist someone." class="muted" />
          <HBox class="roleFoot" justifyContent="SpaceBetween" alignItems="Center">
            <Text text="Login: recruiter / recruiter" class="muted" />
            <Button text="Review" type="Default" press=".go" icon="sap-icon://navigation-right-arrow" iconFirst="false">
              <customData><core:CustomData key="url" value="recruiter-dashboard/webapp/index.html" /></customData>
            </Button>
          </HBox>
        </VBox>
        <VBox class="step roleCard">
          <HBox alignItems="Center" class="sapUiSmallMarginBottom">
            <core:Icon src="sap-icon://business-objects-experience" size="1.75rem" class="roleIcon" />
            <Title text="I'm a leader or in HR" level="H4" class="sapUiSmallMarginBegin" wrapping="true" />
          </HBox>
          <Text text="See what biased filters would have cost in project delays, change the hiring rules and check job ads for biased wording." class="muted" />
          <HBox class="roleFoot" justifyContent="SpaceBetween" alignItems="Center">
            <Text text="Login: leader / leader" class="muted" />
            <Button text="Open" type="Default" press=".go" icon="sap-icon://navigation-right-arrow" iconFirst="false">
              <customData><core:CustomData key="url" value="control-centre/webapp/index.html" /></customData>
            </Button>
          </HBox>
        </VBox>
      </l:Grid>

      <Title text="How it works" level="H3" class="sapUiMediumMarginTop sapUiSmallMarginBottom" />
      <l:Grid defaultSpan="XL3 L3 M6 S12" vSpacing="1" hSpacing="1">
        <VBox class="step"><core:HTML content="&lt;div class='stepNo'&gt;1&lt;/div&gt;" /><Title text="Find every skill" level="H5" wrapping="true" />
          <Text class="muted sapUiTinyMarginTop" text="Agent 1 reads any CV, even life experience like caregiving or volunteering, and builds a skills passport with proof for each skill." /></VBox>
        <VBox class="step"><core:HTML content="&lt;div class='stepNo'&gt;2&lt;/div&gt;" /><Title text="Hide bias, score fairly" level="H5" wrapping="true" />
          <Text class="muted sapUiTinyMarginTop" text="Agent 3 hides name, age, gender, college and career breaks, scores on skills only, and proves it with a fairness check." /></VBox>
        <VBox class="step"><core:HTML content="&lt;div class='stepNo'&gt;3&lt;/div&gt;" /><Title text="Close the gap" level="H5" wrapping="true" />
          <Text class="muted sapUiTinyMarginTop" text="Agent 2 finds the fewest course hours that get someone shortlisted, fitted to their time, phone and language." /></VBox>
        <VBox class="step"><core:HTML content="&lt;div class='stepNo'&gt;4&lt;/div&gt;" /><Title text="Show the value" level="H5" wrapping="true" />
          <Text class="muted sapUiTinyMarginTop" text="Agent 4 joins hiring results with project data to show what biased filters would have cost in project delays." /></VBox>
      </l:Grid>

      <Text class="muted sapUiMediumMarginTop" text="Built with SAP CAP, SAP Fiori / SAPUI5, SAP HANA Cloud (SQLite locally) and optionally SAP Generative AI Hub. Developer links: /intake, /recruiter, /control, /admin (OData V4)." />
    </VBox>
  </ScrollContainer>
</mvc:View>`
  const Home = Controller.extend('saplings.Home', {
    go(e) {
      window.location.href = e.getSource().data('url')
    }
  })
  XMLView.create({ definition: view, controller: new Home() }).then((v) => v.placeAt('content'))
})
