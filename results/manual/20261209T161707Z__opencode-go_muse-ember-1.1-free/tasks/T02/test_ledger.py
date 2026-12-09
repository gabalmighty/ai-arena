import unittest

from ledger import Ledger


def ev(event_id="e1", invoice_id="inv-1", kind="charge", cents=1000):
    return {"event_id": event_id, "invoice_id": invoice_id, "kind": kind, "cents": cents}


class LedgerTest(unittest.TestCase):
    def setUp(self):
        self.ledger = Ledger()

    def test_charge_increases_balance_and_unknown_is_zero(self):
        self.assertEqual(self.ledger.balance("nope"), 0)
        self.assertEqual(self.ledger.apply(ev(cents=750)), 750)
        self.assertEqual(self.ledger.balance("inv-1"), 750)

    def test_identical_replay_changes_nothing_and_returns_current(self):
        self.ledger.apply(ev(event_id="e1", cents=1000))
        self.ledger.apply(ev(event_id="e2", cents=500))
        result = self.ledger.apply(ev(event_id="e1", cents=1000))
        self.assertEqual(result, 1500)
        self.assertEqual(self.ledger.balance("inv-1"), 1500)

    def test_conflicting_replay_raises_and_preserves_state(self):
        self.ledger.apply(ev(event_id="e1", cents=1000))
        with self.assertRaises(ValueError):
            self.ledger.apply(ev(event_id="e1", cents=999))
        with self.assertRaises(ValueError):
            self.ledger.apply(ev(event_id="e1", kind="refund", cents=1000))
        with self.assertRaises(ValueError):
            self.ledger.apply(ev(event_id="e1", invoice_id="inv-2", cents=1000))
        self.assertEqual(self.ledger.balance("inv-1"), 1000)
        self.assertEqual(self.ledger.balance("inv-2"), 0)

    def test_invalid_amounts_and_types_rejected_without_registering(self):
        for bad_cents in (0, -5, 1.5, "100", True, False, None):
            with self.assertRaises(ValueError, msg=f"cents={bad_cents!r}"):
                self.ledger.apply(ev(event_id="bad", cents=bad_cents))
        self.assertEqual(self.ledger.balance("inv-1"), 0)
        # Rejected id was not registered: a valid reuse of that id succeeds.
        self.assertEqual(self.ledger.apply(ev(event_id="bad", cents=200)), 200)

    def test_invalid_ids_kinds_and_shapes_rejected(self):
        bad_events = [
            ev(event_id=""),
            ev(event_id=123),
            ev(event_id=None),
            ev(invoice_id=""),
            ev(invoice_id=42),
            ev(kind="Charge"),
            ev(kind="transfer"),
            ev(kind=None),
            {"event_id": "x", "invoice_id": "inv-1", "kind": "charge"},  # no cents
            {"invoice_id": "inv-1", "kind": "charge", "cents": 1},  # no event_id
            "not-a-dict",
            None,
            ["e1"],
        ]
        for bad in bad_events:
            with self.assertRaises(ValueError, msg=f"event={bad!r}"):
                self.ledger.apply(bad)
        self.assertEqual(self.ledger.balance("inv-1"), 0)

    def test_refund_decreases_and_exact_refund_to_zero(self):
        self.ledger.apply(ev(event_id="e1", cents=1000))
        self.assertEqual(self.ledger.apply(ev(event_id="e2", kind="refund", cents=400)), 600)
        self.assertEqual(self.ledger.apply(ev(event_id="e3", kind="refund", cents=600)), 0)

    def test_refund_overdraw_rejected_state_unchanged_and_not_registered(self):
        self.ledger.apply(ev(event_id="e1", cents=300))
        with self.assertRaises(ValueError):
            self.ledger.apply(ev(event_id="e2", kind="refund", cents=301))
        self.assertEqual(self.ledger.balance("inv-1"), 300)
        # e2 was not registered, so it can be reused for a valid smaller refund.
        self.assertEqual(self.ledger.apply(ev(event_id="e2", kind="refund", cents=300)), 0)

    def test_refund_without_charge_rejected(self):
        with self.assertRaises(ValueError):
            self.ledger.apply(ev(kind="refund", cents=1))
        self.assertEqual(self.ledger.balance("inv-1"), 0)

    def test_two_invoices_are_independent(self):
        self.ledger.apply(ev(event_id="e1", invoice_id="inv-1", cents=1000))
        self.ledger.apply(ev(event_id="e2", invoice_id="inv-2", cents=250))
        self.ledger.apply(ev(event_id="e3", invoice_id="inv-1", kind="refund", cents=1000))
        self.assertEqual(self.ledger.balance("inv-1"), 0)
        self.assertEqual(self.ledger.balance("inv-2"), 250)
        # Event ids are global: reusing e2 for another invoice is a conflict.
        with self.assertRaises(ValueError):
            self.ledger.apply(ev(event_id="e2", invoice_id="inv-1", cents=250))


if __name__ == "__main__":
    unittest.main()
