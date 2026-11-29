/*
  The three personas, their demo PINs and what each may do. The capability list mirrors the
  server's role checks (lib/server/http.ts guards and STATUS_ROLES in lib/server/session.ts),
  so what this page promises is what the API enforces.
*/
import type { Role } from "@/lib/session";

export const DEMO_PIN: Record<Role, string> = { owner: "2036", supervisor: "1111", mistri: "2222" };

export const PERSONAS: { role: Role; title: string; hi: string; who: string; uses: string; main?: boolean }[] = [
  { role: "owner", title: "Owner", hi: "मालिक", who: "The shop owner. Decides where money goes and gets the WhatsApp approval request.", uses: "Full access: every screen and every action. Use this one to see the whole product.", main: true },
  { role: "supervisor", title: "Supervisor", hi: "सुपरवाइज़र", who: "Runs the floor day to day: machines, sensors, alerts and who works on what.", uses: "Everything except spending decisions, plant settings and people." },
  { role: "mistri", title: "Mistri", hi: "मिस्त्री", who: "The technician on the machine, often working in Hindi on a phone or tablet.", uses: "Works the jobs: checklists, findings, parts used. Cannot approve spending." },
];

export const CAPABILITIES: { what: string; owner: boolean; supervisor: boolean; mistri: boolean }[] = [
  { what: "See every screen: floor, diagnosis, energy, twins, learn, assistant", owner: true, supervisor: true, mistri: true },
  { what: "Acknowledge alerts", owner: true, supervisor: true, mistri: true },
  { what: "Start jobs, tick checklists, complete with parts used", owner: true, supervisor: true, mistri: true },
  { what: "Assign jobs and set priority", owner: true, supervisor: true, mistri: false },
  { what: "Add machines, create and revoke device keys, reset baselines", owner: true, supervisor: true, mistri: false },
  { what: "Adjust spares stock, view audit log and metrics", owner: true, supervisor: true, mistri: false },
  { what: "Approve, defer or reject repairs (spend money)", owner: true, supervisor: false, mistri: false },
  { what: "Plant settings, team accounts, signed health records", owner: true, supervisor: false, mistri: false },
];
