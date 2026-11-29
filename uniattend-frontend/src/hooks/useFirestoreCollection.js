import { useEffect, useRef, useState } from "react";
import {
    collection,
    doc,
    onSnapshot,
    writeBatch
} from "firebase/firestore";

import { db } from "../firebase";

function documentId(collectionName, item) {
    return String(
        collectionName === "courses"
            ? item.code
            : item.id
    );
}

function serialize(items) {
    return JSON.stringify(
        [...items].sort((a, b) => {
            const left = String(a.id ?? a.code);
            const right = String(b.id ?? b.code);
            return left.localeCompare(right);
        })
    );
}

async function syncCollectionChanges(
    collectionName,
    changedItems,
    deletedIds
) {
    const operations = [
        ...changedItems.map(item => ({
            type: "set",
            id: documentId(collectionName, item),
            item
        })),
        ...deletedIds.map(id => ({
            type: "delete",
            id
        }))
    ];

    for (let offset = 0; offset < operations.length; offset += 450) {
        const batch = writeBatch(db);
        const chunk = operations.slice(offset, offset + 450);

        chunk.forEach(op => {
            const ref = doc(collection(db, collectionName), op.id);
            if (op.type === "delete") {
                batch.delete(ref);
            } else {
                batch.set(ref, op.item, { merge: true });
            }
        });

        await batch.commit();
    }
}

export default function useFirestoreCollection(
    collectionName,
    enabled = true
) {
    const [items, setItems] = useState([]);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState(null);
    const lastSnapshot = useRef(null);
    const lastItems = useRef(new Map());
    const writeQueue = useRef(Promise.resolve());

    useEffect(() => {
        if (!enabled) {
            setReady(false);
            return undefined;
        }

        setReady(false);

        return onSnapshot(
            collection(db, collectionName),
            snapshot => {
                const nextItems = snapshot.docs.map(item => ({
                    ...item.data(),
                    id: item.data().id ?? item.id
                }));

                lastSnapshot.current = serialize(nextItems);
                lastItems.current = new Map(
                    nextItems.map(item => [
                        documentId(collectionName, item),
                        item
                    ])
                );
                setItems(nextItems);
                setError(null);
                setReady(true);
            },
            snapshotError => {
                setError(snapshotError);
                setReady(true);
            }
        );
    }, [collectionName, enabled]);

    useEffect(() => {
        if (!enabled || !ready || error) return;

        const nextSnapshot = serialize(items);
        if (nextSnapshot === lastSnapshot.current) return;

        const currentIds = new Set(
            items.map(item => documentId(collectionName, item))
        );

        const changedItems = items.filter(item =>
            JSON.stringify(item) !== JSON.stringify(
                lastItems.current.get(
                    documentId(collectionName, item)
                )
            )
        );

        const deletedIds = [...lastItems.current.keys()].filter(
            id => !currentIds.has(id)
        );

        if (!changedItems.length && !deletedIds.length) {
            lastSnapshot.current = nextSnapshot;
            return;
        }

        const previousSnapshot = lastSnapshot.current;
        lastSnapshot.current = nextSnapshot;
        writeQueue.current = writeQueue.current
            .then(() =>
                syncCollectionChanges(
                    collectionName,
                    changedItems,
                    deletedIds
                )
            )
            .then(() => {
                changedItems.forEach(item => {
                    lastItems.current.set(
                        documentId(collectionName, item),
                        item
                    );
                });
                deletedIds.forEach(id => {
                    lastItems.current.delete(id);
                });
                setError(null);
            })
            .catch(writeError => {
                lastSnapshot.current = previousSnapshot;
                setError(writeError);
            });
    }, [collectionName, enabled, error, items, ready]);

    return { items, setItems, ready, error };
}
