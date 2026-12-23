import numpy as np

from liveness_identity import (
    validate_identity_embeddings
)


# Construct artificial embeddings
person_a = np.zeros(512, dtype=np.float32)
person_a[0] = 1.0

person_b = np.zeros(512, dtype=np.float32)
person_b[1] = 1.0


# Test 1: Consistent identity
embeddings = [
    person_a.copy()
    for _ in range(7)
]

result = validate_identity_embeddings(
    embeddings,
    0.50
)

assert result.shape == (512,)

print("Test 1: Consistent facial identity PASSED")


# Test 2: Different identity at a checkpoint
embeddings = [
    person_a.copy()
    for _ in range(7)
]

embeddings[3] = person_b.copy()

try:

    validate_identity_embeddings(
        embeddings,
        0.50
    )

except ValueError:

    print("Test 2: Inconsistent identity rejected PASSED")

else:

    raise AssertionError(
        "Different identity was incorrectly accepted."
    )


# Test 3: Insufficient identity evidence
try:

    validate_identity_embeddings(
        [person_a.copy() for _ in range(6)],
        0.50
    )

except ValueError:

    print("Test 3: Insufficient evidence rejected PASSED")

else:

    raise AssertionError(
        "Insufficient evidence was accepted."
    )


# Test 4: Invalid embedding
embeddings = [
    person_a.copy()
    for _ in range(7)
]

embeddings[2] = np.zeros(
    512,
    dtype=np.float32
)

try:

    validate_identity_embeddings(
        embeddings,
        0.50
    )

except ValueError:

    print("Test 4: Invalid embedding rejected PASSED")

else:

    raise AssertionError(
        "Invalid embedding was accepted."
    )


print("\nAll identity consistency tests PASSED.")