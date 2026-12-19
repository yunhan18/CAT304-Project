import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Field } from "./FormElements";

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
    const [isFiltering, setIsFiltering] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(0);

    useEffect(() => {
        if (!isOpen) {
            setSearchText(selected?.label ?? "");
            setIsFiltering(false);
        }
    }, [selected?.label, isOpen]);

    const filteredOptions = isFiltering
        ? options.filter((option) => option.label.toLowerCase().includes(searchText.trim().toLowerCase()))
        : options;

    // Discard unmatched text when focus moves outside the combobox.
    useEffect(() => {
        function handleOutsideClick(event) {
            if (containerRef.current?.contains(event.target)) return;
            const exactMatch = options.find((option) =>
                option.label.toLowerCase() === searchText.trim().toLowerCase()
            );
            if (exactMatch) {
                onChange(exactMatch.value);
                setSearchText(exactMatch.label);
            } else {
                setSearchText(selected?.label ?? "");
            }
            setIsFiltering(false);
            setIsOpen(false);
        }

        document.addEventListener("mousedown", handleOutsideClick);
        return () => document.removeEventListener("mousedown", handleOutsideClick);
    }, [onChange, options, searchText, selected?.label]);

    useEffect(() => {
        if (!isOpen || !listRef.current) return;
        const activeOption = listRef.current.querySelector("[data-highlighted='true']");
        activeOption?.scrollIntoView({ block: "nearest" });
    }, [highlightedIndex, isOpen]);

    function selectOption(option) {
        onChange(option.value);
        setSearchText(option.label);
        setIsFiltering(false);
        setIsOpen(false);
    }

    function handleInputChange(event) {
        const next = event.target.value;
        const exactMatch = options.find((option) =>
            option.label.toLowerCase() === next.trim().toLowerCase()
        );
        setSearchText(next);
        setIsFiltering(true);
        setIsOpen(true);
        setHighlightedIndex(0);
        // Only a listed label may update the selected ID; partial text just filters options.
        onChange(exactMatch?.value ?? "");
    }

    function handleKeyDown(event) {
        if (!isOpen && ["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            setIsOpen(true);
            const selectedIndex = filteredOptions.findIndex((option) => option.value === value);
            setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
            return;
        }

        if (!isOpen) return;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setHighlightedIndex((previous) =>
                filteredOptions.length ? (previous + 1) % filteredOptions.length : 0
            );
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setHighlightedIndex((previous) =>
                filteredOptions.length
                    ? (previous - 1 + filteredOptions.length) % filteredOptions.length
                    : 0
            );
        } else if (event.key === "Enter" && filteredOptions[highlightedIndex]) {
            event.preventDefault();
            selectOption(filteredOptions[highlightedIndex]);
        } else if (event.key === "Escape") {
            event.preventDefault();
            setIsOpen(false);
            setSearchText(selected?.label ?? "");
            setIsFiltering(false);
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
                        onFocus={() => {
                            setIsOpen(true);
                            setSearchText(selected?.label ?? "");
                            setIsFiltering(false);
                            const selectedIndex = options.findIndex((option) => option.value === value);
                            setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
                        }}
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
                                event.preventDefault();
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
                            if (isOpen) {
                                setIsOpen(false);
                                setSearchText(selected?.label ?? "");
                                setIsFiltering(false);
                            } else {
                                setIsOpen(true);
                                setSearchText(selected?.label ?? "");
                                setIsFiltering(false);
                                const selectedIndex = options.findIndex((option) => option.value === value);
                                setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
                            }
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
