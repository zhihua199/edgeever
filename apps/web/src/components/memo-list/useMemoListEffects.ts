import {
  useEffect,
  useRef,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import type { Virtualizer } from "@tanstack/react-virtual";
import type { MemoFilterMode, MemoListDensity, MemoSortMode } from "@/lib/app-helpers";
import { resolveSelectionMoveTargetNotebookId } from "@/lib/app-helpers";

const isDesktopViewport = () => window.matchMedia("(min-width: 1024px)").matches;

export type UseMemoListEffectsOptions = {
  view: string;
  notebookId?: string;
  search: string;
  searchFocusToken: number;
  mobileSearchActive: boolean;
  filterMode: MemoFilterMode;
  filterOptionValues: MemoFilterMode[];
  sortMode: MemoSortMode;
  hideRowPages?: boolean;
  listDensity: MemoListDensity;
  isDesktopList: boolean;
  setIsDesktopList: (isDesktop: boolean) => void;
  showCompactDescription: boolean;
  hasMoreMemos: boolean;
  isLoadingMoreMemos: boolean;
  onLoadMoreMemos: () => void;
  selectionMode: boolean;
  selectedMemoId: string | null;
  selectedIndex: number;
  selectedMemoIds: Set<string>;
  visibleMemoIds: string[];
  lastSelectedMemoId: string | null;
  setLastSelectedMemoId: (id: string | null) => void;
  moveTargetNotebookId: string;
  setMoveTargetNotebookId: (id: string) => void;
  moveNotebookIds: string[];
  canCreateMemo: boolean;
  fileDragActive: boolean;
  setFileDragActive: (active: boolean) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  mobileSearchInputRef: RefObject<HTMLInputElement | null>;
  listRootRef: RefObject<HTMLDivElement | null>;
  listScrollRef: RefObject<HTMLDivElement | null>;
  memoListVirtualizer: Virtualizer<HTMLDivElement, Element>;
  onFilterModeChange: (filterMode: MemoFilterMode) => void;
  onClearSelection: () => void;
  onReplaceSelection: (memoIds: string[]) => void;
  onDeleteMemo: (memoId: string) => void;
  onDeleteSelectedMemos: () => void;
  onSelectAllVisibleMemos: () => void;
  onImportMarkdownFiles: (files: File[]) => void;
  onClearContextMenu: () => void;
  setDesktopActionsOpen: (open: boolean) => void;
  setDesktopFilterOpen: (open: boolean) => void;
  setDesktopSortOpen: (open: boolean) => void;
  setMobileListActionsOpen: (open: boolean) => void;
  setMobileMoveOpen: (open: boolean) => void;
  setMobileMoreOpen: (open: boolean) => void;
};

export function useMemoListEffects({
  view,
  notebookId,
  search,
  searchFocusToken,
  mobileSearchActive,
  filterMode,
  filterOptionValues,
  sortMode,
  hideRowPages,
  listDensity,
  isDesktopList,
  setIsDesktopList,
  showCompactDescription,
  hasMoreMemos,
  isLoadingMoreMemos,
  onLoadMoreMemos,
  selectionMode,
  selectedMemoId,
  selectedIndex,
  selectedMemoIds,
  visibleMemoIds,
  lastSelectedMemoId,
  setLastSelectedMemoId,
  moveTargetNotebookId,
  setMoveTargetNotebookId,
  moveNotebookIds,
  canCreateMemo,
  fileDragActive,
  setFileDragActive,
  searchInputRef,
  mobileSearchInputRef,
  listRootRef,
  listScrollRef,
  memoListVirtualizer,
  onFilterModeChange,
  onClearSelection,
  onReplaceSelection,
  onDeleteMemo,
  onDeleteSelectedMemos,
  onSelectAllVisibleMemos,
  onImportMarkdownFiles,
  onClearContextMenu,
  setDesktopActionsOpen,
  setDesktopFilterOpen,
  setDesktopSortOpen,
  setMobileListActionsOpen,
  setMobileMoveOpen,
  setMobileMoreOpen,
}: UseMemoListEffectsOptions) {
  const previousSelectionModeRef = useRef(selectionMode);
  const skipSelectedMemoAutoScrollRef = useRef(false);
  const savedListScrollRef = useRef<{ memoId: string | null; scrollTop: number } | null>(null); const restoringRef = useRef(false); const pendingListRestoreRef = useRef(false); const listRestoreCancelledRef = useRef(false); const restoreUntilRef = useRef(0); const lastSavedAtRef = useRef(0);

  // Mobile hides the list (display:none) while a note is open, which drops
  // the virtualized scroller's position. Persist it and restore on return.
  useEffect(() => {
    const scrollContainer = listScrollRef.current;
    if (!scrollContainer) return;
    const storageKey = "edgeever:memo-list-scroll";
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as
        | { memoId: string | null; scrollTop: number }
        | null;
      if (saved && typeof saved.scrollTop === "number") { savedListScrollRef.current = saved; lastSavedAtRef.current = Date.now(); }
    } catch {
      // sessionStorage unavailable; in-memory ref still covers pane switches.
    }
    const persistListScroll = (memoId: string | null) => {
      if (scrollContainer.getClientRects().length === 0) return;
      savedListScrollRef.current = { memoId, scrollTop: scrollContainer.scrollTop };
      lastSavedAtRef.current = Date.now();
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(savedListScrollRef.current));
      } catch {
        // Ignore storage failures (private mode, quota).
      }
    };
    // Save the exact position in the capture phase of the tap that opens a
    // note, before the list is hidden and its scrollTop can be dropped or
    // overwritten. Returning then restores this precise value.
    const handleListClickCapture = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const memoId = target?.closest("[data-memo-id]")?.getAttribute("data-memo-id");
      if (memoId) persistListScroll(memoId);
    };
    let frame = 0;
    const handleScroll = () => { if (restoringRef.current || Date.now() < restoreUntilRef.current) return; if (scrollContainer.scrollTop === 0 && (savedListScrollRef.current?.scrollTop ?? 0) > 0 && (pendingListRestoreRef.current || Date.now() - lastSavedAtRef.current < 2000)) return;
      if (scrollContainer.getClientRects().length === 0) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (scrollContainer.getClientRects().length === 0) return;
        if (restoringRef.current || Date.now() < restoreUntilRef.current) return; if (scrollContainer.scrollTop === 0 && (savedListScrollRef.current?.scrollTop ?? 0) > 0 && (pendingListRestoreRef.current || Date.now() - lastSavedAtRef.current < 2000)) return; savedListScrollRef.current = { memoId: selectedMemoId, scrollTop: scrollContainer.scrollTop }; lastSavedAtRef.current = Date.now();
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(savedListScrollRef.current));
        } catch {
          // Ignore storage failures (private mode, quota).
        }
      });
    };
    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });
    scrollContainer.addEventListener("click", handleListClickCapture, true); const cancelListRestore = () => { scrollContainer.style.visibility = ""; listRestoreCancelledRef.current = true; pendingListRestoreRef.current = false; restoringRef.current = false; restoreUntilRef.current = 0; }; scrollContainer.addEventListener("pointerdown", cancelListRestore, { passive: true }); scrollContainer.addEventListener("touchstart", cancelListRestore, { passive: true }); scrollContainer.addEventListener("wheel", cancelListRestore, { passive: true });
    let restoreFrame = 0;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) {
        pendingListRestoreRef.current = true;
        // Hide while the pane is away so the return never paints the
        // dropped (top) position for a frame before restoring.
        if (!isDesktopViewport()) scrollContainer.style.visibility = "hidden";
        return;
      }
      const saved = savedListScrollRef.current;
      if (isDesktopViewport() || !saved) {
        pendingListRestoreRef.current = false;
        scrollContainer.style.visibility = "";
        return;
      }
      const wasPendingRestore = pendingListRestoreRef.current;
      if (!wasPendingRestore && Math.abs(scrollContainer.scrollTop - saved.scrollTop) <= 1) {
        scrollContainer.style.visibility = "";
        return;
      }
      // Restore the exact saved position while hidden: no scrollToIndex,
      // so the list reappears precisely where it was left. Show it once
      // scrollTop stays within 1px of the saved value for two consecutive
      // frames, or after 600ms at the latest to avoid a blank list.
      scrollContainer.style.visibility = "hidden";
      restoringRef.current = true;
      restoreUntilRef.current = Date.now() + 700;
      listRestoreCancelledRef.current = false;
      let stableFrames = 0;
      const deadline = performance.now() + 600;
      const stopRestore = () => {
        cancelAnimationFrame(restoreFrame);
        scrollContainer.style.visibility = "";
        restoringRef.current = false;
        pendingListRestoreRef.current = false;
        restoreUntilRef.current = 0;
      };
      const restore = () => {
        if (listRestoreCancelledRef.current) { stopRestore(); return; }
        if (scrollContainer.getClientRects().length === 0) {
          // Hidden again before finishing; stay hidden for the next return.
          pendingListRestoreRef.current = true;
          restoringRef.current = false;
          restoreUntilRef.current = 0;
          return;
        }
        if (Math.abs(scrollContainer.scrollTop - saved.scrollTop) > 1) {
          stableFrames = 0;
          scrollContainer.scrollTop = saved.scrollTop;
        } else {
          stableFrames += 1;
        }
        if (stableFrames >= 2 || performance.now() >= deadline) { stopRestore(); return; }
        restoreFrame = requestAnimationFrame(restore);
      };
      cancelAnimationFrame(restoreFrame);
      restoreFrame = requestAnimationFrame(restore);
    });
    observer.observe(scrollContainer);
    return () => {
      cancelAnimationFrame(restoreFrame);
      scrollContainer.style.visibility = "";
      cancelAnimationFrame(frame);
      scrollContainer.removeEventListener("scroll", handleScroll);
      scrollContainer.removeEventListener("click", handleListClickCapture, true); scrollContainer.removeEventListener("pointerdown", cancelListRestore); scrollContainer.removeEventListener("touchstart", cancelListRestore); scrollContainer.removeEventListener("wheel", cancelListRestore);
      observer.disconnect();
    };
  }, [listScrollRef, memoListVirtualizer, selectedIndex, selectedMemoId]);

  useEffect(() => {
    const nextTargetId = resolveSelectionMoveTargetNotebookId(
      moveTargetNotebookId,
      moveNotebookIds,
      notebookId,
    );
    if (nextTargetId !== moveTargetNotebookId) {
      setMoveTargetNotebookId(nextTargetId);
    }
  }, [moveNotebookIds, moveTargetNotebookId, notebookId, setMoveTargetNotebookId]);

  useEffect(() => {
    if (searchFocusToken === 0) return;
    if (mobileSearchActive && !isDesktopViewport()) {
      mobileSearchInputRef.current?.focus();
      return;
    }
    searchInputRef.current?.focus();
  }, [mobileSearchActive, mobileSearchInputRef, searchFocusToken, searchInputRef]);

  useEffect(() => {
    if (!filterOptionValues.includes(filterMode)) {
      onFilterModeChange("all");
    }
  }, [filterMode, filterOptionValues, onFilterModeChange]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktopList(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [setIsDesktopList]);

  useEffect(() => {
    memoListVirtualizer.measure();
  }, [isDesktopList, listDensity, showCompactDescription, memoListVirtualizer]);

  useEffect(() => {
    if (!hasMoreMemos || isLoadingMoreMemos) return;
    const scrollContainer = listScrollRef.current;
    if (!scrollContainer) return;
    const handleScroll = () => {
      const remaining =
        scrollContainer.scrollHeight -
        scrollContainer.scrollTop -
        scrollContainer.clientHeight;
      if (remaining < 480) onLoadMoreMemos();
    };
    handleScroll();
    scrollContainer.addEventListener("scroll", handleScroll, { passive: true }); const cancelListRestore = () => { scrollContainer.style.visibility = ""; listRestoreCancelledRef.current = true; pendingListRestoreRef.current = false; restoringRef.current = false; restoreUntilRef.current = 0; }; scrollContainer.addEventListener("pointerdown", cancelListRestore, { passive: true }); scrollContainer.addEventListener("touchstart", cancelListRestore, { passive: true }); scrollContainer.addEventListener("wheel", cancelListRestore, { passive: true });
    return () => { scrollContainer.removeEventListener("scroll", handleScroll); scrollContainer.removeEventListener("pointerdown", cancelListRestore); scrollContainer.removeEventListener("touchstart", cancelListRestore); scrollContainer.removeEventListener("wheel", cancelListRestore); };
  }, [hasMoreMemos, isLoadingMoreMemos, listScrollRef, onLoadMoreMemos]);

  useEffect(() => {
    const scrollContainer = listScrollRef.current;
    if (!scrollContainer) return;
    skipSelectedMemoAutoScrollRef.current = true;
    scrollContainer.scrollTo({ top: 0, behavior: "auto" });
    const resetSkipTimer = window.setTimeout(() => {
      skipSelectedMemoAutoScrollRef.current = false;
    }, 0);
    return () => window.clearTimeout(resetSkipTimer);
  }, [filterMode, hideRowPages, listScrollRef, notebookId, search, sortMode, view]);

  useEffect(() => {
    if (!selectionMode || selectedMemoIds.size === 0) return;
    const visibleMemoIdSet = new Set(visibleMemoIds);
    const nextSelectedMemoIds = Array.from(selectedMemoIds).filter((memoId) =>
      visibleMemoIdSet.has(memoId),
    );
    if (nextSelectedMemoIds.length === selectedMemoIds.size) return;
    if (nextSelectedMemoIds.length === 0) {
      onClearSelection();
      return;
    }
    onReplaceSelection(nextSelectedMemoIds);
  }, [onClearSelection, onReplaceSelection, selectedMemoIds, selectionMode, visibleMemoIds]);

  useEffect(() => {
    if (!selectedMemoId || selectedIndex < 0 || !isDesktopViewport()) return;
    if (skipSelectedMemoAutoScrollRef.current) {
      skipSelectedMemoAutoScrollRef.current = false;
      return;
    }
    if (!listScrollRef.current) return;
    memoListVirtualizer.scrollToIndex(selectedIndex, { align: "auto" });
  }, [listScrollRef, memoListVirtualizer, selectedMemoId, selectedIndex]);

  useEffect(() => {
    const wasSelectionMode = previousSelectionModeRef.current;
    previousSelectionModeRef.current = selectionMode;
    if (!wasSelectionMode || selectionMode || !isDesktopViewport()) return;

    const activeElement = document.activeElement;
    const listRoot = listRootRef.current;
    const shouldRestoreFocus =
      !activeElement ||
      activeElement === document.body ||
      (activeElement instanceof HTMLElement && Boolean(listRoot?.contains(activeElement)));
    if (!shouldRestoreFocus) return;

    const memoIdToFocus = lastSelectedMemoId ?? selectedMemoId ?? visibleMemoIds[0];
    if (!memoIdToFocus) return;

    const focusIndex = visibleMemoIds.indexOf(memoIdToFocus);
    if (focusIndex >= 0) {
      memoListVirtualizer.scrollToIndex(focusIndex, { align: "auto" });
    }
    window.setTimeout(() => {
      const scrollContainer = listScrollRef.current;
      if (!scrollContainer) return;
      const escapedMemoId = CSS.escape(memoIdToFocus);
      const memoButton = scrollContainer.querySelector<HTMLButtonElement>(
        `[data-memo-id="${escapedMemoId}"] button`,
      );
      memoButton?.focus({ preventScroll: true });
    }, 0);
  }, [
    lastSelectedMemoId,
    listRootRef,
    listScrollRef,
    memoListVirtualizer,
    selectedMemoId,
    selectionMode,
    visibleMemoIds,
  ]);

  useEffect(() => {
    if (!selectionMode) {
      setMobileMoveOpen(false);
      setMobileMoreOpen(false);
      return;
    }
    setDesktopActionsOpen(false);
    setDesktopFilterOpen(false);
    setDesktopSortOpen(false);
    onClearContextMenu();
    setMobileListActionsOpen(false);
    setMobileMoveOpen(false);
    setMobileMoreOpen(false);
  }, [
    onClearContextMenu,
    selectionMode,
    setDesktopActionsOpen,
    setDesktopFilterOpen,
    setDesktopSortOpen,
    setMobileListActionsOpen,
    setMobileMoreOpen,
    setMobileMoveOpen,
  ]);

  const hasFileDrag = (event: ReactDragEvent<HTMLDivElement>) =>
    Array.from(event.dataTransfer.types).includes("Files");

  const handleFileDragEnter = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!canCreateMemo || view === "trash" || !hasFileDrag(event)) return;
    event.preventDefault();
    setFileDragActive(true);
  };

  const handleFileDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!canCreateMemo || view === "trash" || !hasFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (!fileDragActive) setFileDragActive(true);
  };

  const handleFileDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return;
    }
    setFileDragActive(false);
  };

  const handleFileDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!canCreateMemo || view === "trash" || !hasFileDrag(event)) return;
    event.preventDefault();
    setFileDragActive(false);
    onImportMarkdownFiles(Array.from(event.dataTransfer.files));
  };

  const handleListKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!isDesktopViewport()) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;

    if (event.key === "Escape" && selectionMode) {
      event.preventDefault();
      event.stopPropagation();
      onClearContextMenu();
      onClearSelection();
      setLastSelectedMemoId(null);
      return;
    }

    if (
      !event.altKey &&
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "a"
    ) {
      if (visibleMemoIds.length === 0) return;
      event.preventDefault();
      onClearContextMenu();
      onSelectAllVisibleMemos();
      return;
    }

    const isDeleteSelectedShortcut =
      !event.altKey &&
      (event.key === "Delete" ||
        ((event.ctrlKey || event.metaKey) && event.key === "Backspace"));

    if (isDeleteSelectedShortcut) {
      if (selectionMode && selectedMemoIds.size > 0) {
        event.preventDefault();
        onClearContextMenu();
        onDeleteSelectedMemos();
        return;
      }
      if (!selectedMemoId || !visibleMemoIds.includes(selectedMemoId)) return;
      event.preventDefault();
      onClearContextMenu();
      onDeleteMemo(selectedMemoId);
    }
  };

  return {
    handleFileDragEnter,
    handleFileDragOver,
    handleFileDragLeave,
    handleFileDrop,
    handleListKeyDown,
  };
}
