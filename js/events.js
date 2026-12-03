/**
 * Central event delegation.
 *
 * The markup declares intent with data attributes only — no inline event handler
 * attributes (`onclick`, `oninput`, ...) anywhere:
 *
 *   data-action="selectPosTab" data-arg="名詞"   // click
 *   data-dblclick-action="handleMeaningTextClick" // dblclick
 *   data-input-action="onSearchInput"             // input
 *
 * A single listener per event type sits on `document`, so dynamically rendered
 * markup (cards, chips, pagination) is wired the moment it is inserted.
 */
import { store } from './state.js';
import { toggleTheme } from './theme.js';
import { refreshGalleryData } from './data.js';
import {
  onSearchInput, selectQuickFilter, selectLengthTab, selectInitialTab, selectKindTab,
  selectEtymologyTab, selectPosTab, selectLevelTab, showMorePosTabs, selectIrregularTab,
  showMoreIrregularTabs, selectSortField, selectSortOrder, selectScriptVariant,
  resetFineFilters, resetDisplaySettings, resetFilterAndDisplay, openFilterModal,
  closeFilterModalOnBackdrop, closeDisplayModalOnBackdrop, closeCatalogPanels
} from './filter.js';
import { toggleSidebar, closeSidebarOnMobile, switchCollection } from './components/sidebar.js';
import { selectPageSize, goToPage } from './components/pagination.js';
import {
  openMeaningModal, closeDetailModal, closeDetailModalOnBackdrop, navigateToTerm,
  openCollectionModal, closeCollectionModal, closeCollectionModalOnBackdrop,
  closeDescriptionModal, closeDescriptionModalOnBackdrop, handleMeaningTextClick,
  handleCollectionDescriptionClick, handleCuratorClick, closeProfileModal,
  closeProfileModalOnBackdrop, handleStdictReferenceClick
} from './components/modal.js';
import { handleConjugationClick, closeConjugationModal, closeConjugationModalOnBackdrop } from './components/conjugation.js';
import { switchView } from './router.js';

/**
 * action name -> handler({ arg, el, event }).
 * `arg` is the element's `data-arg`, `el` the element carrying the action attribute.
 */
export const ACTIONS = {
  // Chrome / navigation
  toggleSidebar: () => toggleSidebar(),
  closeSidebarOnMobile: () => closeSidebarOnMobile(),
  toggleTheme: () => toggleTheme(),
  switchView: ({ arg, event }) => switchView(arg, event),
  switchCollection: ({ arg }) => switchCollection(arg),
  refreshGalleryData: () => refreshGalleryData(store.get().currentCollectionId),

  // Catalog search / quick filters
  onSearchInput: () => onSearchInput(),
  selectQuickFilter: ({ arg, el }) => selectQuickFilter(arg, el),
  selectLengthTab: ({ arg, el }) => selectLengthTab(arg, el),
  selectInitialTab: ({ arg, el }) => selectInitialTab(arg, el),
  selectKindTab: ({ arg, el }) => selectKindTab(arg, el),
  selectEtymologyTab: ({ arg, el }) => selectEtymologyTab(arg, el),
  selectPosTab: ({ arg, el }) => selectPosTab(arg, el),
  selectLevelTab: ({ arg, el }) => selectLevelTab(arg, el),
  selectIrregularTab: ({ arg, el }) => selectIrregularTab(arg, el),
  showMorePosTabs: () => showMorePosTabs(),
  showMoreIrregularTabs: () => showMoreIrregularTabs(),

  // Display settings
  selectSortField: ({ arg, el }) => selectSortField(arg, el),
  selectSortOrder: ({ arg, el }) => selectSortOrder(arg, el),
  selectScriptVariant: ({ arg, el }) => selectScriptVariant(arg, el),
  selectPageSize: ({ arg, el }) => selectPageSize(arg, el),
  goToPage: ({ arg }) => goToPage(Number(arg)),
  resetFineFilters: () => resetFineFilters(),
  resetDisplaySettings: () => resetDisplaySettings(),
  resetFilterAndDisplay: () => resetFilterAndDisplay(),
  openFilterModal: () => openFilterModal(),
  closeCatalogPanels: () => closeCatalogPanels(),
  closeFilterModalOnBackdrop: ({ event }) => closeFilterModalOnBackdrop(event),
  closeDisplayModalOnBackdrop: ({ event }) => closeDisplayModalOnBackdrop(event),

  // Item / Collection modals
  openMeaningModal: ({ el }) => openMeaningModal(Number(el?.getAttribute('data-row-index'))),
  closeDetailModal: () => closeDetailModal(),
  closeDetailModalOnBackdrop: ({ event }) => closeDetailModalOnBackdrop(event),
  openCollectionModal: () => openCollectionModal(),
  closeCollectionModal: () => closeCollectionModal(),
  closeCollectionModalOnBackdrop: ({ event }) => closeCollectionModalOnBackdrop(event),
  closeDescriptionModal: () => closeDescriptionModal(),
  closeDescriptionModalOnBackdrop: ({ event }) => closeDescriptionModalOnBackdrop(event),
  closeProfileModal: () => closeProfileModal(),
  closeProfileModalOnBackdrop: ({ event }) => closeProfileModalOnBackdrop(event),
  handleMeaningTextClick: () => handleMeaningTextClick(),
  handleCollectionDescriptionClick: () => handleCollectionDescriptionClick(),
  handleCuratorClick: () => handleCuratorClick(),

  // Conjugation
  handleConjugationClick: () => handleConjugationClick(),
  closeConjugationModal: () => closeConjugationModal(),
  closeConjugationModalOnBackdrop: ({ event }) => closeConjugationModalOnBackdrop(event)
};

/** Nearest ancestor (inclusive) carrying `attr`, tolerant of the test DOM stub. */
function closestWithAttr(target, attr) {
  if (!target?.closest) return null;
  return target.closest(`[${attr}]`);
}

/** Runs the action declared in `attr` on the closest matching ancestor of the target. */
export function dispatchAction(event, attr) {
  const el = closestWithAttr(event?.target, attr);
  if (!el) return false;
  const name = el.getAttribute(attr);
  const handler = ACTIONS[name];
  if (!handler) return false;
  handler({ arg: el.getAttribute('data-arg') ?? undefined, el, event });
  return true;
}

/** Delegated listeners for every user interaction declared in the markup. */
export function initEventDelegation(root = document) {
  if (typeof root?.addEventListener !== 'function') return;

  root.addEventListener('click', (e) => {
    const chip = closestWithAttr(e.target, 'data-term');
    if (chip?.classList?.contains?.('awsui-recommendation-chip')) {
      navigateToTerm(chip.getAttribute('data-term'));
      return;
    }
    if (e.target?.closest?.('#modal-reference')) {
      handleStdictReferenceClick(e);
      return;
    }
    dispatchAction(e, 'data-action');
  });

  root.addEventListener('dblclick', (e) => dispatchAction(e, 'data-dblclick-action'));
  root.addEventListener('input', (e) => dispatchAction(e, 'data-input-action'));
}
