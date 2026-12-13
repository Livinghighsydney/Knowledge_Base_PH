import { REGION_BADGE, REGION_FLAG_SVG } from "../../constants/region.js";

const FLAG_SRC = `data:image/svg+xml;utf8,${encodeURIComponent(REGION_FLAG_SVG)}`;

// Small "flag + country" pill so staff can tell at a glance which region's
// knowledge base they are in. Values come from constants/region.js.
export default function RegionBadge({ size = "md" }) {
  if (!REGION_BADGE) return null;
  return (
    <span className={`region-badge region-badge--${size}`} title={`Living High ${REGION_BADGE}`}>
      <img className="region-badge__flag" src={FLAG_SRC} alt="" aria-hidden="true" />
      {REGION_BADGE}
    </span>
  );
}
