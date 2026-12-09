import unittest

from ledger import Ledger


def ev(eid, inv, kind, cents):
    return {"event_id": eid, "invoice_id": inv, "kind": kind, "cents": cents}


class LedgerTests(unittest.TestCase):
    def test_charge_increases_balance(self):
        ledger = Ledger()
        self.assertEqual(ledger.apply(ev("e1", "inv-a", "charge", 100)), 100)
        self.assertEqual(ledger.apply(ev("e2", "inv-a", "charge", 50)), 150)
        self.assertEqual(ledger.balance("inv-a"), 150)

    def test_duplicate_identical_replay_is_noop(self):
        ledger = Ledger()
        event = ev("e1", "inv-a", "charge", 100)
        self.assertEqual(ledger.apply(event), 100)
        self.assertEqual(ledger.apply(dict(event)), 100)  # same contents, not same object
        self.assertEqual(ledger.balance("inv-a"), 100)

    def test_conflicting_replay_same_id_raises(self):
        ledger = Ledger()
        ledger.apply(ev("e1", "inv-a", "charge", 100))
        with self.assertRaises(ValueError):
            ledger.apply(ev("e1", "inv-a", "charge", 50))
        with self.assertRaises(ValueError):
            ledger.apply(ev("e1", "inv-b", "charge", 100))
        with self.assertRaises(ValueError):
            ledger.apply(ev("e1", "inv-a", "refund", 100))
        self.assertEqual(ledger.balance("inv-a"), 100)
        self.assertEqual(ledger.balance("inv-b"), 0)

    def test_invalid_amount_and_type(self):
        ledger = Ledger()
        for bad in (0, -5, True, False, "100", 10.5, None):
            with self.assertRaises(ValueError, msg=f"cents={bad!r}"):
                ledger.apply(ev("bad", "inv-a", "charge", bad))
        for bad_kind in ("transfer", "", None):
            with self.assertRaises(ValueError, msg=f"kind={bad_kind!r}"):
                ledger.apply(ev("bad2", "inv-a", bad_kind, 100))
        self.assertEqual(ledger.balance("inv-a"), 0)

    def test_invalid_event_shape(self):
        ledger = Ledger()
        with self.assertRaises(ValueError):
            ledger.apply("not-a-dict")
        with self.assertRaises(ValueError):
            ledger.apply({"event_id": "", "invoice_id": "inv-a", "kind": "charge", "cents": 10})
        with self.assertRaises(ValueError):
            ledger.apply({"event_id": "e1", "invoice_id": "", "kind": "charge", "cents": 10})
        with self.assertRaises(ValueError):
            ledger.apply({"event_id": "e1", "invoice_id": "inv-a", "kind": "charge"})

    def test_refund_overdraw_rejected_without_state_change(self):
        ledger = Ledger()
        ledger.apply(ev("e1", "inv-a", "charge", 100))
        with self.assertRaises(ValueError):
            ledger.apply(ev("e2", "inv-a", "refund", 101))
        self.assertEqual(ledger.balance("inv-a"), 100)

    def test_refund_reduces_balance_never_below_zero(self):
        ledger = Ledger()
        ledger.apply(ev("e1", "inv-a", "charge", 100))
        self.assertEqual(ledger.apply(ev("e2", "inv-a", "refund", 40)), 60)
        self.assertEqual(ledger.apply(ev("e3", "inv-a", "refund", 60)), 0)
        with self.assertRaises(ValueError):
            ledger.apply(ev("e4", "inv-a", "refund", 1))
        self.assertEqual(ledger.balance("inv-a"), 0)

    def test_state_immutable_after_rejection(self):
        ledger = Ledger()
        ledger.apply(ev("e1", "inv-a", "charge", 100))
        with self.assertRaises(ValueError):  # invalid amount, new ID
            ledger.apply(ev("e2", "inv-a", "charge", -1))
        self.assertEqual(ledger.balance("inv-a"), 100)
        # e2 was never registered: a valid event reusing it must be processed.
        self.assertEqual(ledger.apply(ev("e2", "inv-a", "charge", 25)), 125)

    def test_two_invoices_are_independent(self):
        ledger = Ledger()
        ledger.apply(ev("e1", "inv-a", "charge", 100))
        ledger.apply(ev("e2", "inv-b", "charge", 300))
        ledger.apply(ev("e3", "inv-a", "refund", 30))
        self.assertEqual(ledger.balance("inv-a"), 70)
        self.assertEqual(ledger.balance("inv-b"), 300)
        with self.assertRaises(ValueError):
            ledger.apply(ev("e4", "inv-a", "refund", 71))
        self.assertEqual(ledger.balance("inv-b"), 300)
        self.assertEqual(ledger.balance("inv-a"), 70)


if __name__ == "__main__":
    unittest.main(verbosity=2)
