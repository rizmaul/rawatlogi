// Site entry: picks the app for the current URL and loads only that app.
import { resolvePath } from "./shell/apps";

const root = document.getElementById("root")!;
const route = resolvePath(window.location.pathname, window.location.search);

if (route.kind === "redirect") window.location.replace(route.to);
else if (route.kind === "app") route.app.load().then((m) => m.mount(root));
else import("./shell/AppPicker").then((m) => m.mount(root, route.kind === "notFound"));
