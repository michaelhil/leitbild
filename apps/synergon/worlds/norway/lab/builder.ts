// The lab's builder script: what goes wrong in a builder is told to window.lab (./watch.ts), then the builder itself, unchanged (../builder.ts),
// then what stands between it and the page while the lab's server keeps finished scenery (./keep.ts).
import "./watch.ts"; import "../builder.ts"; import "./keep.ts";
