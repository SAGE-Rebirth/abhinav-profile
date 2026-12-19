/** Opens a project's tower at the chosen floor and shows what happened that day. */
export function mountTower(tower: HTMLElement) {
  const floors = [...tower.querySelectorAll<HTMLLIElement>('li[data-floor]')];
  const day = tower.querySelector<HTMLElement>('.day');
  const link = tower.querySelector<HTMLAnchorElement>('.day-link');
  if (!day || !link) return;

  const open = (chosen: HTMLLIElement) => {
    const level = Number(chosen.dataset.floor);
    for (const f of floors) {
      f.classList.toggle('lifted', Number(f.dataset.floor) > level);
      f.querySelector('button')?.setAttribute('aria-pressed', String(f === chosen));
    }
    tower.classList.add('open');
    day.textContent = chosen.dataset.label ?? '';
    link.href = chosen.dataset.href ?? link.href;
    link.textContent = 'See these commits on GitHub';
  };
  for (const floor of floors) {
    const button = floor.querySelector('button');
    button?.addEventListener('click', () => open(floor));
    button?.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && open(floor));
  }
}
