// The page script for a drive through a session of the scenario model in the lab: window.lab (../lab.ts), then the page of a session as a release
// holds it (../../session/page.ts). ./serve.ts builds it in place of ../../page.ts, says the files in the address and passes the page's messages on;
// the released page never includes anything of this folder.
import "../lab.ts";
import "../../session/page.ts";
