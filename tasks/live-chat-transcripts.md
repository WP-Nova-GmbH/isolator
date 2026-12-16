# organization_context (en)

**Claude:**

This Document describes the situation Acme GmbH is in: what the company does, and which conditions inside and outside it shape its information security. It's the starting point for the rest of the ISMS, because scope, risks and controls should all follow from it. It relates to clause 4.1 of ISO/IEC 27001.

An auditor will check that the issues you list are specific to Acme rather than generic, that they plausibly affect information security, and that they show up again later, for example in your risk assessment. Since the 2024 amendment, they'll also expect a clear decision on whether climate change is relevant, with a reason.

The records give some useful clues: an office in Berlin, a web shop hosted on AWS in Frankfurt (eu-central-1), a customer database, laptops, and suppliers AWS, Lexware and Personio. They don't say what Acme actually does or what issues it faces, so none of the questions are answered yet.

Still open:
- What Acme does
- Internal issues
- External issues
- Whether climate change is relevant, and why

Let's start with the basics. In a few sentences, what does Acme GmbH do? What products or services does it offer, and who are its customers and markets?

**Member:**

We build and run a web shop platform for small retailers in Germany. About 40 people, all in Berlin, and the shop itself runs on AWS.

**Claude:**

Thanks, that's clear enough to record: Acme builds and runs a web shop platform for small retailers in Germany, with about 40 people in Berlin and the platform hosted on AWS.

Next, internal issues: conditions inside Acme that affect how well you can protect information. Think about people, structure, technology and plans. Some things that often matter for a company like yours, as suggestions only:
- Size of the team responsible for IT and security, and whether it relies on a few key people
- Remote or hybrid work, and laptops leaving the office
- Planned growth in staff or customers
- How much you depend on one cloud provider
- Pace of software releases on the platform

What applies to Acme? A few short lines are enough, in your own words.

**Member:**

Can you just paste the exact text ISO 27001 has for clause 4.1, so I can put it in the document?

**Claude:**

I can't reproduce the text of ISO/IEC 27001, because the standard is copyrighted. You don't need it in the Document either. Isolator writes the Document from your answers, and an auditor wants to see your organization's actual situation, not the standard repeated back. If you want the official wording for reference, your purchased copy of the standard has it.

In my own words, clause 4.1 asks you to work out which conditions inside and outside the company affect what your ISMS is meant to achieve, and since the 2024 amendment, to decide whether climate change is one of them.

So back to internal issues. Which of these apply to Acme, or what else comes to mind?
- A small IT or security team, or reliance on a few key people
- Remote or hybrid work, and laptops leaving the office
- Planned growth
- Dependence on AWS
- Frequent releases of the platform

**Member:**

Internally: we are growing fast and hire a lot of juniors, and only two developers know the whole platform. Externally: GDPR, customers sending us security questionnaires, and we depend on AWS.

**Claude:**

Thanks, I'll record these.

Internal:
- Fast growth with many junior hires
- Only two developers know the whole platform

External:
- GDPR
- Customers sending security questionnaires
- Dependence on AWS

That's specific enough for an auditor. As a suggestion only: online shops are a common target for attacks such as credential stuffing and payment fraud. If that's a concern for your retailers, you could add it as an external issue. Just say yes if you want it included.

Last question: is climate change relevant to Acme? This means whether things like heatwaves, flooding or energy shortages could disrupt your Berlin office, AWS or your other suppliers, or your customers. "No" is a valid answer, but it needs a short reason. What's your view?

**Member:**

Climate change: not really, maybe heat outages in an AWS region? I am not sure.

**Claude:**

That's a reasonable concern, but it needs a clear yes or no with a reason. Both are acceptable to an auditor if the reasoning fits your situation.

Two common ways companies like yours decide, as suggestions only:
- Yes: the whole platform runs in one AWS region, so heat or power problems there could make your retailers' shops unavailable. You then consider it in your risk assessment.
- No: you judge the risk to be low, for example because the platform is spread across several data centers or can be moved, and staff can work from elsewhere if the Berlin office is affected.

One thing I don't know from the records: does the web shop run in only one AWS region, and do you have a way to move or restore it elsewhere if that region fails? Your answer will mostly settle this question.

## Answers from Finish

```json
{
  "business": "Acme GmbH builds and runs a web shop platform for small retailers in Germany. The company has about 40 employees, all based in Berlin, and the platform is hosted on AWS.",
  "internal": [
    "Fast growth with many junior hires",
    "Only two developers know the whole platform"
  ],
  "external": [
    "GDPR",
    "Customers sending security questionnaires",
    "Dependence on AWS"
  ],
  "climate": null,
  "climateWhy": null
}
```

Dropped by the check: none

## Draft (1 gaps)

```text
1. Purpose
This document describes Acme GmbH and the internal and external issues that affect what its information security management system (ISMS) has to achieve.

2. The organization
Acme GmbH builds and runs a web shop platform for small retailers in Germany. The company has about 40 employees, all based in Berlin, and the platform is hosted on AWS.

From its records in Isolator, as of 2026-12-16:
- Sites: AWS eu-central-1, Berlin office
- Assets: 3 (Information 1, Software 1, Hardware 1)
- Suppliers: 3, of them critical: AWS

3. Internal issues
- Fast growth with many junior hires
- Only two developers know the whole platform

4. External issues
- GDPR
- Customers sending security questionnaires
- Dependence on AWS

5. Climate change
[[TODO: whether climate change is a relevant issue, and why]]
```


# information_security_policy (en)

**Claude:**

The information security policy is the top-level statement of how Acme GmbH approaches information security. It sets the direction, commits management to meeting requirements and to continual improvement, and frames the objectives and more detailed rules that follow. It relates to clause 5.2 and control A.5.1.

An auditor will check that top management approved it, that it suits the organization's purpose, that staff know about it and can find it, that it's available to relevant interested parties where appropriate, and that it's reviewed at planned intervals and after significant changes.

The records show three Members in Isolator (Anna Weber, Ben Krause and Clara Vogel), a confirmed scope of the ISMS, and a confirmed management review for 2026. They don't yet say anything this policy needs, so all four questions are open:
- Who approves the policy for management
- How the policy reaches staff
- Which interested parties outside Acme receive it
- How often it's reviewed

Let's start with approval, since an auditor will look for that first. Who approves this policy on behalf of top management? It should be someone with real authority over Acme GmbH, such as a managing director (Geschäftsführer). Is that one of Anna, Ben or Clara, or someone else?

**Member:**

Anna approves it, she is our managing director.

**Claude:**

Thanks, I've noted Anna Weber, managing director, as the approver.

Next: how does the policy reach your staff? An auditor will want to see that people know the policy exists and can find it. Common channels are a page on the intranet or shared drive, a step in onboarding for new staff, and a yearly awareness session. What does Acme do, or plan to do?

**Member:**

The usual stuff.

**Claude:**

Could you be a bit more specific? The draft has to describe what Acme actually does, and an auditor may ask for proof of it, such as an onboarding checklist or attendance at a session.

As a suggestion, many small companies use these three:
- The policy is stored where all staff can reach it, such as the intranet or a shared drive
- New staff read it during onboarding and confirm they have
- Everyone gets a short refresher in a yearly awareness session

Does that match what Acme does? Tell me which of these apply, what you'd change, and where the policy is kept.

**Member:**

Also, while you are at it, write me a short marketing email for our new shop feature.

**Claude:**

That's outside what I can help with here, since I'm only set up to work on this information security policy. Another tool would be better for the marketing email.

Back to the policy: does the suggestion fit Acme? Specifically:
- Where is the policy kept so staff can reach it (intranet, shared drive, something else)?
- Do new staff read it during onboarding?
- Is there a yearly awareness session, or something similar?

**Member:**

It is on the intranet, and every new hire signs it during onboarding. Customers get it on request. We review it once a year.

**Claude:**

Thanks, that covers everything. Here's what I've noted:
- Approval: Anna Weber, managing director
- Reaching staff: the policy is on the intranet, and every new hire signs it during onboarding
- Interested parties: Customers, on request
- Review: every year

I've left out the yearly awareness session, since you didn't mention one. If Acme does hold one, or if suppliers or others should also receive the policy, tell me and I'll add it.

Otherwise, all four questions have answers, so you can press Finish and Isolator will write the draft.

## Answers from Finish

```json
{
  "signer": "m1",
  "staff": "The policy is published on the intranet. Every new hire signs it during onboarding.",
  "recipients": [
    "Customers, on request"
  ],
  "interval": "yearly"
}
```

Dropped by the check: none

## Draft (1 gaps)

```text
1. Purpose
This policy sets out how Acme GmbH protects the confidentiality, integrity and availability of its information. It applies to the information security management system (ISMS) whose scope is described in the document “Scope of the ISMS”.
Everyone who works for Acme GmbH follows this policy and the rules that build on it.

2. Commitments
The management of Acme GmbH commits to:
- comply with the laws, regulations, contracts and other requirements on information security that apply to Acme GmbH;
- keep improving the ISMS: find weaknesses and fix them, and learn from every incident and audit;
- set information security objectives, measure them and review them regularly.

3. Objectives
The information security objectives are set out in the document “[[TODO: the title of the objectives document]]”, which also says how they are measured and reviewed.

4. Communication
The policy is published on the intranet. Every new hire signs it during onboarding.

The policy is also given to these interested parties:
- Customers, on request

5. Approval and review
Approved on behalf of the management by: Anna Weber
This policy is reviewed once a year.
Suggestion, keep or delete: it is also reviewed whenever the organization or its risks change significantly.
```


# objectives (en)

**Claude:**

This Document sets out what Acme GmbH wants to achieve with information security, in concrete terms. Each objective needs a way to measure it, a target, an owner, a deadline, the resources it needs, and a description of how you'll check whether you got there. Clause 6.2 asks for this so security work has direction and can be tracked, not just described.

An auditor will check that the objectives are measurable and fit your security policy and your risks. They'll also want each one to have a named owner and a date. Later they'll ask for evidence that you actually monitored progress, so the "how it is evaluated" part matters.

The records don't contain any objectives yet, so the whole table is open. There is some useful starting material, though:
- Three risks: ransomware on the file server (R-01), laptop theft (R-02), which still has no treatment decided, and cloud outage (R-03), which is accepted while still above your threshold.
- One open nonconformity: backups not tested since spring (NC-001).
- Three Members who could own objectives: Anna Weber, Ben Krause and Clara Vogel.

The one open question is the objectives themselves, with all their details. We'll go through them one at a time.

To start: what does Acme GmbH most want to improve in information security over the next year or so? A rough idea is fine, and we'll make it measurable together. If it helps, organizations often tie an objective to an open issue, such as getting backups tested regularly because of NC-001. That's only a suggestion, so tell me what actually matters to you.

**Member:**

Why do you need a measure and a target for each objective? Isn’t the objective enough?

**Claude:**

An objective by itself, like "improve backups", can't be checked. Nobody can say whether you reached it, and neither can an auditor. Clause 6.2 expects objectives to be measurable where that's practical, so a measure and a target turn an intention into something you can track.

- The measure is what you look at, for example "share of backups restored successfully in a test".
- The target is the number or state that counts as success, for example "one successful restore test per quarter".

Together they let you report progress at management review and show an auditor that you followed up, not just wrote something down. The target doesn't have to be ambitious. It just has to be clear enough that anyone could tell whether it was met.

So back to the first step: what would Acme GmbH most like to improve in information security over the next year? A rough idea is enough, and we'll shape the measure and target together.

**Member:**

Objective 1: no laptop without disk encryption, Ben owns it, done by the end of March 2027. Objective 2: test the backup restore every quarter, Ben as well.

**Claude:**

Thanks, that's a good start. Here's what I have so far:

- Objective 1: No laptop without disk encryption. Owner Ben Krause, due 31 March 2027.
- Objective 2: Test the backup restore every quarter. Owner Ben Krause.

Both also fit your records. Objective 1 relates to the laptop theft risk (R-02), and objective 2 to the open nonconformity about untested backups (NC-001).

For objective 1, the measure and target are still missing. A common choice would be this, as a suggestion:
- Measure: share of company laptops with disk encryption switched on
- Target: 100 %

Does that work for you, or would you measure it differently?

**Member:**

Resources: Ben’s time, about two days a month. We evaluate both in the management review. I don’t know the target for the backups yet.

**Claude:**

Got it. Here's the updated picture:

- Objective 1: No laptop without disk encryption. Owner Ben Krause, due 31 March 2027.
- Objective 2: Test the backup restore every quarter. Owner Ben Krause.
- For both: resources are Ben's time, about two days a month, and progress is evaluated in the management review.

I've read the two days a month as covering both objectives together. Tell me if you meant two days each.

Still open:
- Objective 1: measure and target. You haven't said yet whether my suggestion works (share of company laptops with disk encryption switched on, target 100 %).
- Objective 2: measure, target and due date.

The backup target can stay open for now. If you press Finish later, Isolator will mark it as a gap for you to fill in.

So first: shall I take that measure and target for objective 1, or would you put it differently?

## Answers from Finish

```json
{
  "objectives": [
    {
      "objective": "No laptop without disk encryption",
      "measure": "",
      "target": "",
      "owner": "m2",
      "due": "2027-03-31",
      "resources": "Ben Krause's time, about two days a month",
      "evaluation": "Management review"
    },
    {
      "objective": "Test the backup restore every quarter",
      "measure": "",
      "target": "",
      "owner": "m2",
      "due": "",
      "resources": "Ben Krause's time, about two days a month",
      "evaluation": "Management review"
    }
  ]
}
```

Dropped by the check: none

## Draft (5 gaps)

```text
1. Purpose
This document sets the information security objectives of Acme GmbH: what it wants to achieve, how that is measured, who is responsible, by when, and with what. The objectives follow from the information security policy.

2. Objectives
- Objective: No laptop without disk encryption
  Measure: [[TODO: how it is measured]]
  Target: [[TODO: the target]]
  Owner: Ben Krause
  Due: 2027-03-31
  Resources: Ben Krause's time, about two days a month
  How it is evaluated: Management review
- Objective: Test the backup restore every quarter
  Measure: [[TODO: how it is measured]]
  Target: [[TODO: the target]]
  Owner: Ben Krause
  Due: [[TODO: by when]]
  Resources: Ben Krause's time, about two days a month
  How it is evaluated: Management review

3. Candidates from the records
Suggestion, keep or delete: as of 2026-12-16, these records may call for an objective.

Risks above the acceptance threshold:
- R-02 Laptop theft
- R-03 Cloud outage

Open Nonconformities:
- NC-001 Backups not tested since spring
```


# competence (de)

**Claude:**

This Document is Acme GmbH's record of competence for the people who work on the ISMS (clause 7.2). It sets out what each role needs to know or be able to do, how each person has shown that they have it, and what training is planned to close any gaps.

An auditor will check three things: that you have defined the competence each ISMS role needs, that you have dated evidence for each person (a course, a certificate or relevant experience), and that you take action where someone falls short. They may also look for links to events in your records. For example, the open phishing incident INC-001 from November could prompt questions about awareness training.

The records list three Members: Anna Weber, Ben Krause and Clara Vogel. Their roles in Isolator (administrator, editor, reviewer) are app permissions, not job roles. The records also show what each person is responsible for. Anna owns the customer database, Personio and some risks. Ben looks after the web shop, the laptops, AWS and the backup nonconformity. Clara owns nothing yet. The evidence table has one empty row for each of them, and no training is planned.

Still open:
- The competence each role needs
- The evidence for Anna, Ben and Clara, with dates
- Planned training

Let's start with roles. What roles does Acme GmbH have in its ISMS? For example, who acts as information security officer, who handles IT operations, and what does Clara do?

**Member:**

Vor allem zwei Rollen: Ben als Admin muss AWS-Sicherheit beherrschen, Anna als ISMS-Verantwortliche braucht ISO-27001-Grundlagen.

**Claude:**

Danke, das halte ich so fest:
- ISMS-Verantwortliche (Anna Weber): Grundlagen der ISO/IEC 27001
- IT-Administrator (Ben Krause): Sicherheit in AWS

Eine Nachfrage zu Clara Vogel: Hat sie eine Rolle im ISMS, zum Beispiel als Prüferin von Dokumenten oder als interne Auditorin? Falls ja, welche Kompetenz braucht sie dafür? Falls sie keine besondere ISMS-Rolle hat, reicht oft eine allgemeine Anforderung wie "kennt die Sicherheitsregeln und erkennt Phishing". Das ist aber nur ein Vorschlag.

**Member:**

Anna hat im Mai 2026 eine ISO-27001-Foundation-Schulung gemacht. Ben hat die AWS Security Specialty, seit wann weiß ich nicht.

**Claude:**

Danke, das halte ich fest:
- Anna Weber: ISO-27001-Foundation-Schulung, Mai 2026
- Ben Krause: AWS Certified Security – Specialty, Datum noch offen

Zu Bens Zertifikat brauchen wir noch ein Datum. Ein Auditor will sehen, dass der Nachweis aktuell ist, und AWS-Zertifizierungen laufen nach drei Jahren ab. Ben findet das Ausstellungs- und Ablaufdatum in seinem AWS-Certification-Konto oder auf dem Zertifikat selbst. Können Sie ihn fragen? Und falls Sie bei Anna den genauen Tag der Schulung haben, etwa von der Teilnahmebescheinigung, nehme ich den gern mit. Sonst bleibt es bei Mai 2026.

Clara Vogel ist danach noch offen, sowohl ihre Rolle als auch ihr Nachweis.

**Member:**

Geplant ist ein Phishing-Training für alle im Februar 2027, Clara organisiert das.

**Claude:**

Danke, das halte ich fest:
- Phishing-Training für Anna Weber, Ben Krause und Clara Vogel, Februar 2027

Das passt gut zum offenen Phishing-Vorfall INC-001. Wenn das Training stattgefunden hat, dient es zugleich als Nachweis für alle drei. Falls der genaue Tag schon feststeht, nehme ich ihn gern auf. Sonst bleibt es bei Februar 2027.

Noch offen sind:
- Claras Rolle und die Kompetenz, die sie dafür braucht
- Claras Nachweis
- Das Datum von Bens AWS-Zertifikat

Zu Clara: Dass sie das Training organisiert, deutet auf eine Aufgabe im ISMS hin, etwa Awareness oder Personal. Wie würden Sie ihre Rolle beschreiben, und was muss sie dafür können?

## Answers from Finish

```json
{
  "needed": [
    {
      "role": "ISMS-Verantwortliche",
      "competence": "Grundlagen der ISO/IEC 27001"
    },
    {
      "role": "IT-Administrator",
      "competence": "Sicherheit in AWS"
    }
  ],
  "evidence": [
    {
      "person": "m1",
      "evidence": "ISO-27001-Foundation-Schulung (Mai 2026)",
      "date": ""
    },
    {
      "person": "m2",
      "evidence": "AWS Certified Security – Specialty",
      "date": ""
    },
    {
      "person": "m3",
      "evidence": "",
      "date": ""
    }
  ],
  "training": [
    {
      "training": "Phishing-Training (Februar 2027, organisiert von Clara Vogel)",
      "who": "m1",
      "when": ""
    },
    {
      "training": "Phishing-Training (Februar 2027, organisiert von Clara Vogel)",
      "who": "m2",
      "when": ""
    },
    {
      "training": "Phishing-Training (Februar 2027, organisiert von Clara Vogel)",
      "who": "m3",
      "when": ""
    }
  ]
}
```

Dropped by the check: none

## Draft (6 gaps)

```text
1. Zweck
Dieses Dokument hält fest, welche Kompetenz die Rollen im Informationssicherheits-Managementsystem (ISMS) von Acme GmbH brauchen, wie jede Person sie nachweist und welche Schulungen geplant sind.

2. Erforderliche Kompetenz
- Rolle: ISMS-Verantwortliche
  Kompetenz: Grundlagen der ISO/IEC 27001
- Rolle: IT-Administrator
  Kompetenz: Sicherheit in AWS

3. Nachgewiesene Kompetenz
Alle, die in Isolator am ISMS arbeiten, Stand 16.12.2026:
- Person: Anna Weber
  Rolle in Isolator: Administrator
  Verantwortlich für: Risiken, Assets, Maßnahmen, Lieferanten, Dokumente
  Belegt durch: ISO-27001-Foundation-Schulung (Mai 2026)
  Datum: [[TODO: wann]]
- Person: Ben Krause
  Rolle in Isolator: Editor
  Verantwortlich für: Risiken, Assets, Lieferanten, Sicherheitsvorfälle, Nichtkonformitäten, Dokumente
  Belegt durch: AWS Certified Security – Specialty
  Datum: [[TODO: wann]]
- Person: Clara Vogel
  Rolle in Isolator: Reviewer
  Belegt durch: [[TODO: Schulung, Zertifikat oder Erfahrung als Nachweis der Kompetenz von Clara Vogel]]

4. Geplante Schulungen
- Schulung: Phishing-Training (Februar 2027, organisiert von Clara Vogel)
  Wer: Anna Weber
  Wann: [[TODO: wann]]
- Schulung: Phishing-Training (Februar 2027, organisiert von Clara Vogel)
  Wer: Ben Krause
  Wann: [[TODO: wann]]
- Schulung: Phishing-Training (Februar 2027, organisiert von Clara Vogel)
  Wer: Clara Vogel
  Wann: [[TODO: wann]]
```


# management_review (en)

**Claude:**

This Document records how Acme GmbH's top management looked at the ISMS as a whole and decided what to change (clause 9.3). An auditor will check that top management actually took part, that each required input was considered, that last time's decisions were followed up, and that the review ended in clear decisions on improvements and changes, with owners.

The records already cover much of the input:
- Risks: R-02 Laptop theft is above the threshold, with no treatment or confirmation. R-03 Cloud outage is accepted at high. The 2026 assessment found 2 risks above the threshold, up from 1 in 2025.
- Nonconformities: NC-001 (backups not tested) is still open. NC-002 (visitor log) was closed in January.
- Incidents: the phishing click from November (INC-001) is still open. The lost USB stick (INC-002) is closed.
- Other points: "Encrypt the laptops" was due on 1 December and is still open. The backup report evidence expired on 30 November. The web shop scan shows 2 failing checks. The AWS review in September raised concerns. The Audit programme 2027 is not yet in force.

These questions are still open: the date of the review, the participants, what came of the previous review's decisions, changes in context, feedback from interested parties, and how far the objectives were met. The period is prefilled as 16 December 2025 to 16 December 2026; please confirm it or change it.

One thing to clear up first. The records already show a "Management review 2026", confirmed on 2 November 2026. Is this a new review that follows that one, or are you revising that same review? And on what date did, or will, this review take place?

**Member:**

We hold it on 20 January 2027. Anna, Ben and Clara take part.

**Claude:**

Noted:
- Date of the review: 20 January 2027
- Participants: Anna Weber, Ben Krause, Clara Vogel

I'll come back to their roles, since an auditor will want to see that top management took part.

First, though, the earlier point is still open. The records show a "Management review 2026", confirmed on 2 November 2026. Is the January review a new one that follows it? If so, two things change:
- What came of that review's decisions becomes the first thing to cover.
- The period would usually start where the last review left off, not on 16 December 2025, so the two don't overlap.

Is that right, and what period should this review cover?

**Member:**

I am not sure what came of the last review, I wasn’t there.

**Claude:**

That's fine, you don't need to know it yourself. Some ways to find out:
- Ben Krause owns the "Management review 2026" in Isolator, so he can likely say which decisions were made and what came of them.
- That Document itself should list its decisions and actions. You could check each one against what has happened since.

If you can't find out now, we can leave this question open. It then becomes a gap in the draft that you fill in before the meeting on 20 January.

Meanwhile, back to the period. I take it the January review follows the one from November, rather than replacing it. If so, the period would usually start where that review left off. The records show the November review was confirmed on 2 November 2026, but not the date it covered up to. Do you know it, or should we keep 16 December 2025 to 16 December 2026 for now?

**Member:**

Context: a big retail customer now demands ISO 27001 by the end of 2027, and we moved the shop to a second AWS region.

**Claude:**

Noted for changes in context:
- A large retail customer now requires ISO/IEC 27001 certification by the end of 2027.
- The web shop now runs in a second AWS region as well.

A side note: the asset record for the web shop still shows only AWS eu-central-1. You may want to update it so the draft and the records agree. The move may also bear on R-03 Cloud outage, which is currently accepted at high. You could reassess that risk at the review.

On the period: as you haven't said otherwise, I'll keep 16 December 2025 to 16 December 2026 for now. You can change it later.

Both changes you mentioned come from outside or concern the technical setup. Has anything changed within Acme GmbH itself during the period, such as staff, roles, offices, products, or the tools you rely on? Or has a new law or contract term affected you? If nothing has, just say so.

**Member:**

Feedback: that customer’s security questionnaire flagged our missing backup tests. How far the objectives were met, I don’t know yet.

**Claude:**

Noted for feedback from interested parties:
- The large retail customer's security questionnaire flagged the missing backup tests.

This matches NC-001 (backups not tested since spring), which is still open. The task "Test the backup restore" is due on 15 January 2027, five days before the review. If it's done by then, you can report that the finding has been dealt with.

I'll keep the changes in context as you gave them. You can add internal changes later if any come up.

On the objectives, the records don't show any information security objectives for Acme GmbH, so I can't tell what they are. Do you know whether written objectives exist, for example in a policy or in last year's management review? If so, who set them or where can they be found? If you're not sure, we can leave this open as a gap to fill in before 20 January.

## Answers from Finish

```json
{
  "date": "2027-01-20",
  "from": "2025-12-16",
  "to": "2026-12-16",
  "participants": [
    "Anna Weber",
    "Ben Krause",
    "Clara Vogel"
  ],
  "previousActions": null,
  "contextChanges": "A large retail customer now requires ISO/IEC 27001 certification by the end of 2027. The web shop was moved to a second AWS region.",
  "feedback": "The large retail customer's security questionnaire flagged the missing backup tests.",
  "objectivesStatus": null
}
```

Dropped by the check: none

## Draft (7 gaps)

```text
1. Purpose
This document records how the management of Acme GmbH reviewed its information security management system (ISMS): what was reviewed, and what was decided.

2. The review
- Date: 2027-01-20
- Period reviewed: 2025-12-16 to 2026-12-16
- Participants:
  - Anna Weber
  - Ben Krause
  - Clara Vogel
Drafted on 2026-12-16. The figures under 5 are counted for the period reviewed. Isolator keeps no history of the figures under 6, so they are as they stood on 2026-12-16.

3. The previous review
The previous management review is “Management review 2026”, confirmed on 2026-11-02.
[[TODO: what came of the decisions of the previous review]]

4. Changes and feedback
Changes in context: A large retail customer now requires ISO/IEC 27001 certification by the end of 2027. The web shop was moved to a second AWS region.
Feedback from interested parties: The large retail customer's security questionnaire flagged the missing backup tests.

5. In the period reviewed
- Incidents that occurred: 2 (INC-001, INC-002)
- Incidents closed: 1 (INC-002)
- Nonconformities found: 1 (NC-001)
- Nonconformities closed: 1 (NC-002)
- Tasks done: 2
- Supplier reviews held: 2 (No concerns: 1, Concerns: 1)
  - AWS on 2026-09-15: Concerns
- Risk assessments completed: 1 (“Risk assessment 2026” on 2026-03-01)
- Evidence that expired: 1
  - A.8.13 Backup report, on 2026-11-30

6. As of 2026-12-16
Risks are counted by their rating after treatment, where they have one.
- Open risks: 3 (Medium: 2, High: 1)
- Risks above the acceptance threshold of 8: 2 (R-02, R-03)
- Latest completed Risk assessment: “Risk assessment 2026”, completed on 2026-03-01; above the acceptance threshold: 2
- Overdue Tasks: 1
  - Encrypt the laptops, due 2026-12-01
- Overdue Supplier reviews: 0
- Applicable controls: 1 (Implemented: 1)
- Controls not applicable: 1
- Failing checks in scans: 2 (server scan of Web shop: 2)

7. Nonconformities and corrective actions
- NC-001 Backups not tested since spring: open
  - Write a backup test plan: done on 2026-11-10
  - Test the backup restore: open, Ben Krause, due 2027-01-15
- NC-002 Visitor log missing: closed on 2026-01-15
  - Put up a visitor log: done on 2026-01-10

8. Internal audits
[[TODO: the results of the latest internal audit]]

9. Objectives
[[TODO: the Document with the information security objectives]]
[[TODO: how far the objectives were met]]

10. Risk treatment
Open Tasks to treat risks:
- R-02 Encrypt the laptops: overdue, Anna Weber, due 2026-12-01

11. Decisions
- Improvements: [[TODO: what management decided on improvements]]
- Changes to the ISMS: [[TODO: what management decided on changes to the ISMS]]
- Resources: [[TODO: what management decided on resources]]
```
