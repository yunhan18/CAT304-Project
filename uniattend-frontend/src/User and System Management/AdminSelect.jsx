import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Field } from "./FormElements";

// Case-insensitive exact label match.
const findByLabel = (options, text) =>
    options.find((option) => option.label.toLowerCase() === text.trim().toLowerCase());

// Searchable single-select. `value` is the selected option's value; `onChange` receives an
// option value, or "" when the selection is cleared or the typed text matches no option.
export default function AdminSelect({
    label,
    options,
    value,
    onChange,
    placeholder = "Type to search...",
    disabled = false,
    error,
}) {
    const containerRef = useRef(null);
    const listRef = useRef(null);
    const listId = useId();
    const selected = options.find((option) => option.value === value);
    const [isOpen, setIsOpen] = useState(false);
    const [searchText, setSearchText] = useState(selected?.label ?? "");
    const [isFiltering, setIsFiltering] = useState(false); // false = show every option
    const [highlightedIndex, setHighlightedIndex] = useState(0);

    // Keep the text box in sync with the selected option while the menu is closed.
    useEffect(() => {
        if (!isOpen) {
            setSearchText(selected?.label ?? "");
            setIsFiltering(false);
        }
    }, [selected?.label, isOpen]);

    const filteredOptions = isFiltering
        ? options.filter((option) => option.label.toLowerCase().includes(searchText.trim().toLowerCase()))
        : options;

    // Commit an exact match / discard unmatched text when focus moves outside an open combobox.
    useEffect(() => {
        function handleOutsideClick(event) {
            if (containerRef.current?.contains(event.target)) return;
            // A closed combobox has nothing to commit. Calling onChange here would re-fire the
            // parent's handler on every click elsewhere on the page, which e.g. wiped the student
            // chosen in a sibling dropdown whenever the course dropdown re-committed its value.
            if (!isOpen) return;
            const exactMatch = findByLabel(options, searchText);
            if (exactMatch) {
                if (exactMatch.value !== value) onChange(exactMatch.value);
                setSearchText(exactMatch.label);
            } else {
                setSearchText(selected?.label ?? "");
            }
            setIsFiltering(false);
            setIsOpen(false);
        }

        document.addEventListener("mousedown", handleOutsideClick);
        return () => document.removeEventListener("mousedown", handleOutsideClick);
    }, [isOpen, onChange, options, searchText, selected?.label, value]);

    // Keep the highlighted option visible during keyboard navigation.
    useEffect(() => {
        if (!isOpen || !listRef.current) return;
        const activeOption = listRef.current.querySelector("[data-highlighted='true']");
        activeOption?.scrollIntoView({ block: "nearest" });
    }, [highlightedIndex, isOpen]);

    // Opens the full list with the current selection highlighted.
    function openMenu() {
        setIsOpen(true);
        setSearchText(selected?.label ?? "");
        setIsFiltering(false);
        const selectedIndex = options.findIndex((option) => option.value === value);
        setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    }

    // Closes the menu and reverts any unsaved typing.
    function closeMenu() {
        setIsOpen(false);
        setSearchText(selected?.label ?? "");
        setIsFiltering(false);
    }

    function selectOption(option) {
        onChange(option.value);
        setSearchText(option.label);
        setIsFiltering(false);
        setIsOpen(false);
    }

    function handleInputChange(event) {
        const next = event.target.value;
        setSearchText(next);
        setIsFiltering(true);
        setIsOpen(true);
        setHighlightedIndex(0);
        // Only a listed label may update the selected ID; partial text just filters options.
        onChange(findByLabel(options, next)?.value ?? "");
    }

    function handleKeyDown(event) {
        if (!isOpen && ["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            openMenu();
            return;
        }
        if (!isOpen) return;

        const count = filteredOptions.length;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setHighlightedIndex((previous) => (count ? (previous + 1) % count : 0));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setHighlightedIndex((previous) => (count ? (previous - 1 + count) % count : 0));
        } else if (event.key === "Enter" && filteredOptions[highlightedIndex]) {
            event.preventDefault();
            selectOption(filteredOptions[highlightedIndex]);
        } else if (event.key === "Escape") {
            event.preventDefault();
            closeMenu();
        }
    }

    return (
        <Field label={label} error={error}>
            <div className="admin-combobox" ref={containerRef}>
                <div className="admin-combobox-control">
                    <input
                        type="text"
                        role="combobox"
                        aria-expanded={isOpen}
                        aria-haspopup="listbox"
                        aria-autocomplete="list"
                        aria-controls={listId}
                        aria-activedescendant={
                            isOpen && filteredOptions[highlightedIndex]
                                ? `${listId}-option-${highlightedIndex}`
                                : undefined
                        }
                        value={isOpen ? searchText : selected?.label ?? ""}
                        onFocus={openMenu}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDown}
                        placeholder={placeholder}
                        disabled={disabled}
                        aria-invalid={Boolean(error)}
                        autoComplete="off"
                    />
                    {isOpen && searchText && (
                        <button
                            type="button"
                            className="admin-combobox-clear"
                            aria-label={`Clear ${label}`}
                            disabled={disabled}
                            tabIndex={-1}
                            onMouseDown={(event) => {
                                event.preventDefault(); // keep focus in the input
                                onChange("");
                                setSearchText("");
                                setIsFiltering(true);
                                setIsOpen(true);
                                setHighlightedIndex(0);
                            }}
                        >
                            <X size={14} />
                        </button>
                    )}
                    <button
                        type="button"
                        className={`admin-combobox-toggle${isOpen ? " open" : ""}`}
                        aria-label={`${isOpen ? "Close" : "Open"} ${label} options`}
                        aria-expanded={isOpen}
                        disabled={disabled}
                        tabIndex={-1}
                        onMouseDown={(event) => {
                            event.preventDefault();
                            containerRef.current?.querySelector("input")?.focus();
                            if (isOpen) closeMenu();
                            else openMenu();
                        }}
                    >
                        <ChevronDown size={16} />
                    </button>
                </div>
                {isOpen && (
                    <ul id={listId} role="listbox" className="admin-combobox-menu" ref={listRef}>
                        {filteredOptions.length === 0 ? (
                            <li className="admin-combobox-empty">No matching options</li>
                        ) : filteredOptions.map((option, index) => {
                            const isSelected = option.value === value;
                            const isHighlighted = index === highlightedIndex;
                            return (
                                <li
                                    id={`${listId}-option-${index}`}
                                    key={option.value}
                                    role="option"
                                    aria-selected={isSelected}
                                    data-highlighted={isHighlighted}
                                    className={`admin-combobox-option${isSelected ? " selected" : ""}${isHighlighted ? " highlighted" : ""}`}
                                    onMouseEnter={() => setHighlightedIndex(index)}
                                    onMouseDown={(event) => {
                                        event.preventDefault();
                                        selectOption(option);
                                    }}
                                >
                                    <span>{option.label}</span>
                                    {isSelected && <Check size={15} aria-hidden="true" />}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </Field>
    );
}
