// Each contact-sheet frame carries its own view-transition-name, so a full
// navigation back from a photo's page can settle the photo into its frame
// (cross-document transitions match names in the saved pages). The photo
// page gives its picture the same name. Photo ids contain "/", which a
// view-transition-name can't.
export function frameTransitionName(id: string) {
  return `ph-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}
