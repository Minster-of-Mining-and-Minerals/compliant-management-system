import { useMemo } from "react";
import { useGetSectorNodesWithFlatChildrenQuery } from "@/redux/api/sectorNodeApi";

/**
 * Sectors and their departments as one list: "Sector" and "Sector › Department".
 *
 * Built from /sector-nodes/flat, which returns [{ sector, children }].
 */

export function useDepartmentOptions() {
  const { data = [], isLoading } = useGetSectorNodesWithFlatChildrenQuery();
  const options = useMemo(
    () =>
      data.flatMap(({ sector, children = [] }) => [
        { id: sector.sector_node_id, label: sector.name },
        ...children.map((c) => ({ id: c.sector_node_id, label: `${sector.name} › ${c.name}` })),
      ]),
    [data],
  );
  return { options, isLoading };
}
