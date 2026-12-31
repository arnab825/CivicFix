# 🔀 Data Flow Diagrams (DFD Level 0 to Level 4) — CivicFix

---

## 🌐 Level 0: Context Diagram

```mermaid
flowchart LR
  Citizen(["Citizen"]) -->|"Issue Report, Voice/Chat, Feedback"| System(("CivicFix Platform"))
  System -->|"Status Updates, Map, Impact Metrics"| Citizen

  Worker(["Field Worker"]) -->|"Accept Task, Before/After Photos, Resolution"| System
  System -->|"Assignments, Coordination Tasks, Alerts"| Worker

  Admin(["Administrator"]) -->|"Triage, Routing Rules, SLA Policies, User Mgmt"| System
  System -->|"Command Centre KPIs, Analytics, Audit Logs"| Admin
```

---

## 🧩 Level 1: Top-Level System Processes

```mermaid
flowchart TD
  Citizen(["Citizen"]) --> P1["1.0 Auth & Profile"]
  Worker(["Field Worker"]) --> P1
  Admin(["Administrator"]) --> P1
  P1 <--> D1[("D1: Profiles & Auth")]

  Citizen -->|"Submit Complaint"| P2["2.0 Issue Reporting & NLP"]
  P2 <--> D2[("D2: Issues & Images")]
  P2 --> P3["3.0 Department Routing"]
  P3 <--> D3[("D3: Departments, Wards & Rules")]

  P3 --> P4["4.0 Field Operations & Coordination"]
  Worker <--> P4
  P4 <--> D4[("D4: Assignments & Coordination")]

  D2 --> P5["5.0 Analytics, SLA & Public Impact"]
  D4 --> P5
  P5 --> Admin
  P5 --> Citizen
```

---

## 🧠 Level 2: Issue Reporting, NLP & Deterministic Routing (Process 2.0 & 3.0)

```mermaid
flowchart LR
  Citizen(["Citizen"]) -->|"Title, Desc, GPS, Photo"| P21["2.1 Validate & Upload Media"]
  P21 -->|"Image URL"| Cloud[("Cloudinary")]
  P21 --> P22["2.2 Language Detect & Translate"]
  P22 --> P23["2.3 AI Category & Duplicate Check"]
  P23 -->|"Suggested Category"| P31["3.1 Match Ward & Category Rules"]
  P31 <--> D3[("D3: Routing Rules")]
  P31 -->|"Assign Primary Dept"| D2[("D2: Issues")]
```

---

## 👷 Level 3: Field Worker Assignment & Multi-Department Coordination (Process 4.0)

```mermaid
flowchart LR
  Admin(["Administrator"]) -->|"Assign Lead Worker"| P41["4.1 Primary Assignment"]
  Admin -->|"Request Supporting Dept"| P42["4.2 Coordination Request"]
  P41 <--> D4[("D4: Assignments")]
  P42 <--> D5[("D5: Coordination Tasks")]

  Worker(["Field Worker"]) -->|"Accept & Upload Evidence"| P43["4.3 Work Execution"]
  P43 -->|"Verify Supporting Tasks Complete"| P44["4.4 Resolution Gate"]
  D5 --> P44
  P44 -->|"Mark Resolved"| D2[("D2: Issues")]
```

---

## 📊 Level 4: Analytics, SLA Escalation & Audit Logging (Process 5.0)

```mermaid
flowchart LR
  D2[("D2: Issues")] --> P51["5.1 Role-Aware Aggregation"]
  D4[("D4: Assignments")] --> P51
  P51 -->|"Public-Safe Metrics"| PublicUI["Public Impact & Explorer"]
  P51 -->|"Full KPIs & Trends"| AdminUI["Admin Command Centre"]

  D2 --> P52["5.2 SLA Deadline Monitor"]
  P52 -->|"Overdue / Escalation"| D6[("D6: Notifications")]
  P51 --> P53["5.3 Audit Trail Writer"]
  P53 --> D7[("D7: Audit Logs")]
```
