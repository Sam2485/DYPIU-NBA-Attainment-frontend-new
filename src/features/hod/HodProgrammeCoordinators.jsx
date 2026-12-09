import HodSetupWorkflow from './HodSetupWorkflow';

export default function HodProgrammeCoordinators() {
  // Reuse the canonical Step 3 assignment table so this screen and the HOD
  // workflow always assign Programme Coordinators in the same way.
  return <HodSetupWorkflow standaloneCoordinatorAllocation />;
}
