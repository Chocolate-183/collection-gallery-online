/**
 * Main Application Entry Point
 */
import { collectionsConfig } from './config.js';
import { VIEWS } from './constants.js';
import { store } from './state.js';
import { initTheme } from './theme.js';
import { preloadAllCollections, updateStatsView } from './data.js';
import { closeCatalogPanels, initCatalogPanelLayout } from './filter.js';
import { initSidebarState, initSidebarOutsideClick, updateSidebarBadge } from './components/sidebar.js';
import { goToRelativePage } from './components/pagination.js';
import { closeDetailModal, closeCollectionModal, closeDescriptionModal, closeProfileModal } from './components/modal.js';
import { closeConjugationModal, initItemConjugationPager } from './components/conjugation.js';
import { handleHashRoute } from './router.js';
import { initEventDelegation } from './events.js';

const isOpen = id => Boolean(document.getElementById(id)?.classList.contains('open'));

/** Escape closes the top-most layer only. The Notice Panel cannot be dismissed. */
function handleEscape() {
  if (isOpen('notice-modal')) return;
  if (isOpen('description-modal')) closeDescriptionModal();
  else if (isOpen('profile-modal')) closeProfileModal();
  else if (isOpen('conjugation-modal')) closeConjugationModal();
  else if (isOpen('filter-modal') || isOpen('display-modal')) closeCatalogPanels();
  else {
    closeDetailModal();
    closeCollectionModal();
  }
}

const MODAL_IDS = ['notice-modal', 'description-modal', 'profile-modal', 'conjugation-modal', 'filter-modal', 'display-modal', 'detail-modal', 'collection-modal'];

/** True while the user is typing in a field — arrow keys must stay with the caret. */
function isTypingTarget(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** ← / → flip the Catalog page while browsing a gallery (no modal, no text field). */
function handleArrowPaging(e) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (store.get().currentView !== VIEWS.DICTIONARY) return;
  if (isTypingTarget(e.target)) return;
  if (MODAL_IDS.some(isOpen)) return;
  const delta = e.key === 'ArrowLeft' ? -1 : 1;
  if (goToRelativePage(delta)) e.preventDefault();
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  initEventDelegation();
  initSidebarState();
  initSidebarOutsideClick();
  initCatalogPanelLayout();
  initItemConjugationPager();

  const colIds = Object.keys(collectionsConfig);
  colIds.forEach(updateSidebarBadge);
  await preloadAllCollections();
  colIds.forEach(updateSidebarBadge);
  updateStatsView();
  handleHashRoute();

  window.addEventListener('hashchange', handleHashRoute);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') handleEscape();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') handleArrowPaging(e);
  });

});
