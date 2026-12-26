(() => {
  const DEFAULT_COLUMN_TOLERANCE = 4;

  /**
   * Split DOM-ordered grid items into rows by detecting when a column repeats.
   *
   * Google vertically centers cards whose heights differ, so their top
   * coordinates are not a dependable row signal. Column positions remain
   * stable in both left-to-right and right-to-left layouts.
   */
  function groupItemsIntoRows(
    items,
    getLeft = (item) => item.left,
    tolerance = DEFAULT_COLUMN_TOLERANCE
  ) {
    const rows = [];
    let row = [];
    let occupiedColumns = [];

    for (const item of items) {
      const left = Number(getLeft(item));
      if (!Number.isFinite(left)) continue;

      const repeatsColumn = occupiedColumns.some(
        (columnLeft) => Math.abs(columnLeft - left) <= tolerance
      );

      if (row.length > 0 && repeatsColumn) {
        rows.push(row);
        row = [];
        occupiedColumns = [];
      }

      row.push(item);
      occupiedColumns.push(left);
    }

    if (row.length > 0) rows.push(row);
    return rows;
  }

  function calculateMenuPosition({
    metaLeft,
    metaTop,
    metaWidth,
    anchorRight,
    rowTop,
    rowHeight,
    menuWidth,
    menuHeight,
    gap = 6,
    edgeInset = 8,
  }) {
    const maxLeft = Math.max(edgeInset, metaWidth - menuWidth - edgeInset);
    const desiredLeft = anchorRight - metaLeft + gap;
    const left = Math.min(Math.max(desiredLeft, edgeInset), maxLeft);
    const top = Math.max(0, rowTop - metaTop + (rowHeight - menuHeight) / 2);

    return {
      left: Math.round(left),
      top: Math.round(top),
    };
  }

  globalThis.GDFNLayout = Object.freeze({
    calculateMenuPosition,
    groupItemsIntoRows,
  });
})();
