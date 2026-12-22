/**
 * A select-like menu built from a button and a listbox popup, styled the same in every
 * browser (Firefox has no customizable <select>). Keyboard: arrows/Home/End move,
 * Enter/Space choose, Esc closes and Tab leaves; a click outside closes it too.
 */
export interface ListboxOption {
  id: string;
  label: string; // plain text, also the accessible name
  html?: string; // optional richer content (e.g. an icon) shown before the label
  /** Shorter content for the button when this option is selected (defaults to html + label). */
  button?: { html?: string; label: string };
  /** An action at the end of the list (like "new profile"), not a value; never shown as selected. */
  action?: boolean;
}

export interface Listbox {
  root: HTMLElement;
  contains(node: Node): boolean;
}

export function createListbox(
  root: HTMLElement,
  options: ListboxOption[],
  selectedId: string,
  onChoose: (id: string) => void,
): Listbox {
  const button = root.querySelector<HTMLButtonElement>(".select-button");
  const current = root.querySelector<HTMLElement>(".select-current");
  const list = root.querySelector<HTMLUListElement>(".select-list");
  if (!button || !current || !list) throw new Error("listbox markup is incomplete");

  const content = (o: ListboxOption): string =>
    `${o.html ?? ""}<span class="select-label"></span>`;
  const fill = (el: HTMLElement, o: ListboxOption): void => {
    el.innerHTML = content(o);
    const label = el.querySelector(".select-label");
    if (label) label.textContent = o.label;
  };

  list.replaceChildren();
  const items = options.map((o) => {
    const li = document.createElement("li");
    li.id = `${list.id}-${o.id}`;
    li.className = o.action ? "select-option select-action" : "select-option";
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", String(o.id === selectedId));
    fill(li, o);
    list.append(li);
    return li;
  });
  const selectedIndex = Math.max(0, options.findIndex((o) => o.id === selectedId));
  const selected = options[selectedIndex];
  fill(current, selected.button ? { ...selected, ...selected.button } : selected);
  let active = selectedIndex;

  const setActive = (index: number): void => {
    active = Math.min(items.length - 1, Math.max(0, index));
    items.forEach((li, i) => li.classList.toggle("is-active", i === active));
    list.setAttribute("aria-activedescendant", items[active].id);
    items[active].scrollIntoView({ block: "nearest" });
  };

  const isOpen = (): boolean => root.dataset.open === "true";
  const open = (): void => {
    root.dataset.open = "true";
    button.setAttribute("aria-expanded", "true");
    setActive(selectedIndex);
    list.focus({ preventScroll: true });
  };
  const close = (returnFocus = true): void => {
    if (!isOpen()) return;
    root.dataset.open = "false";
    button.setAttribute("aria-expanded", "false");
    if (returnFocus) button.focus({ preventScroll: true });
  };
  const choose = (index: number): void => {
    const o = options[index];
    close();
    if (o && (o.action || index !== selectedIndex)) onChoose(o.id);
  };

  button.addEventListener("click", () => (isOpen() ? close() : open()));
  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      open();
    }
  });
  list.addEventListener("keydown", (event) => {
    switch (event.key) {
      case "ArrowDown":
        setActive(active + 1);
        break;
      case "ArrowUp":
        setActive(active - 1);
        break;
      case "Home":
        setActive(0);
        break;
      case "End":
        setActive(items.length - 1);
        break;
      case "Enter":
      case " ":
        choose(active);
        break;
      case "Escape":
        close();
        break;
      case "Tab":
        close(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  });
  items.forEach((li, index) => {
    li.addEventListener("pointermove", () => {
      if (index !== active) setActive(index);
    });
    li.addEventListener("click", () => choose(index));
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Node && !root.contains(event.target)) close(false);
  });
  list.addEventListener("focusout", (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) close(false);
  });

  return { root, contains: (node) => root.contains(node) };
}
