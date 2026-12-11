import credits from "../legacy/overlays/credits.html?raw";
import toast from "../legacy/overlays/toast.html?raw";
import workspace from "../legacy/overlays/workspace.html?raw";
import settings from "../legacy/overlays/profile-settings.html?raw";
import RawMarkup from "./RawMarkup";

export default function OverlayLayer() {
  return (
    <>
      <RawMarkup html={credits} />
      <RawMarkup html={toast} />
      <RawMarkup html={workspace} />
      <RawMarkup html={settings} />
    </>
  );
}
