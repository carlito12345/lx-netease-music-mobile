import json
import os
import secrets
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, padding
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from manage import init
from store import create_app, decode, encode, load_rsa, TRIAL_SECONDS, ENVELOPE_DOMAIN, REPLY_DOMAIN


class ActivationTest(unittest.TestCase):
    VIN = "L6T7847Z3NN123456"

    @classmethod
    def setUpClass(cls):
        cls.keys = tempfile.TemporaryDirectory()
        cls.key_dir = Path(cls.keys.name)
        with redirect_stdout(StringIO()):
            init(cls.key_dir)
        cls.wrap = load_rsa(cls.key_dir / "wrap.pem").public_key()
        cls.sign = load_rsa(cls.key_dir / "sign.pem").public_key()

    @classmethod
    def tearDownClass(cls):
        cls.keys.cleanup()

    def setUp(self):
        self.storage = tempfile.TemporaryDirectory()
        self.addCleanup(self.storage.cleanup)
        directory = Path(self.storage.name)
        qr = directory / "test.png"
        qr.write_bytes(decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGgAAAABJRU5ErkJggg=="))
        self.db = directory / "orders.sqlite"
        self.now = 1000000
        self.env = {
            "LX_ACTIVATION_ORIGIN": "https://example.test/geely-auth/lx",
            "LX_ACTIVATION_DB": str(self.db),
            "LX_WRAP_KEY_FILE": str(self.key_dir / "wrap.pem"),
            "LX_SIGN_KEY_FILE": str(self.key_dir / "sign.pem"),
            "LX_VIN_KEY_FILE": str(self.key_dir / "vin.key"),
            "LX_ADMIN_BRIDGE_FILE": str(self.key_dir / "admin.key"),
            "LX_WECHAT_QR_FILE": str(qr),
        }
        self.app = create_app(self.env, clock=lambda: self.now)
        self.client = self.app.test_client()
        self.device = ec.generate_private_key(ec.SECP256R1())
        self.admin = {"Authorization": "Bearer " + (self.key_dir / "admin.key").read_bytes().hex()}

    def envelope(self, op="bind", vin=VIN, device=None, at=None):
        device = device or self.device
        public = device.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
        aad = ENVELOPE_DOMAIN + b"\n" + public
        key, iv = os.urandom(32), os.urandom(12)
        wrapped = self.wrap.encrypt(key, padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None))
        payload = json.dumps({"op": op, "vin": vin, "nonce": secrets.token_hex(16),
                              "issuedAt": self.now if at is None else at}).encode()
        body = AESGCM(key).encrypt(iv, payload, aad)
        signature = device.sign(aad + wrapped + iv + body, ec.ECDSA(hashes.SHA256()))
        return {"device": encode(public), "key": encode(wrapped), "iv": encode(iv),
                "body": encode(body), "signature": encode(signature)}

    def unpack(self, response):
        self.assertEqual(response.status_code, 200)
        envelope = response.get_json()
        payload = decode(envelope["payload"])
        self.sign.verify(decode(envelope["signature"]), REPLY_DOMAIN + b"\n" + payload, padding.PKCS1v15(), hashes.SHA256())
        return json.loads(payload)

    def request(self, op, **kwargs):
        return self.unpack(self.client.post("/v1/device", json=self.envelope(op, **kwargs)))

    def shop(self, token, op):
        return self.client.post("/shop/api", json={"token": token, "op": op}).get_json()

    def token(self, **kwargs):
        return self.request("checkout", **kwargs)["checkoutUrl"].split("#")[1]

    def confirm(self, order, trade, amount=3000, headers=None):
        return self.client.post("/internal/orders/confirm", headers=headers or self.admin,
                                json={"id": order, "amount": amount, "wechatTrade": trade})

    def test_trial_bound_to_one_device_and_clock(self):
        self.assertEqual(self.request("status")["state"], "unbound")
        first = self.request("bind")
        self.assertEqual(first["state"], "trial")
        end = first["trialEnds"]
        self.assertEqual(end - self.now, TRIAL_SECONDS)
        other = ec.generate_private_key(ec.SECP256R1())
        self.assertEqual(self.request("bind", device=other)["state"], "conflict")
        self.assertEqual(self.request("bind", vin="L6T7847Z3NN123457")["state"], "conflict")
        self.now = end - 1
        self.assertEqual(self.request("status")["leaseUntil"], end)
        self.now = end
        self.assertEqual(self.request("bind")["state"], "expired")
        self.assertEqual(self.request("bind")["trialEnds"], end)
        self.assertNotIn(self.VIN.encode(), self.db.read_bytes())

    def test_single_order_payment_and_operator_auth(self):
        self.request("bind")
        token = self.token()
        self.assertEqual(self.shop(token, "status")["state"], "ready")
        order = self.shop(token, "create")
        self.assertEqual(order["state"], "pending")
        self.assertEqual(order["amount"], 3000)
        self.assertTrue(order["qr"].startswith("data:image/png;base64,"))
        self.assertEqual(order, self.shop(self.token(), "create"))
        trade = "10000000000000000001"
        self.assertEqual(self.confirm(order["order"], trade, headers={"Authorization": "wrong"}).status_code, 404)
        self.assertEqual(self.confirm(order["order"], trade, amount=2999).status_code, 400)
        self.assertEqual(self.shop(token, "status")["state"], "pending")
        self.assertTrue(self.confirm(order["order"], trade).get_json()["recorded"])
        self.assertFalse(self.confirm(order["order"], trade).get_json()["recorded"])
        self.assertEqual(self.shop(token, "status")["state"], "paid")
        self.assertEqual(self.request("status")["state"], "paid")
        second = {"vin": "L6T7847Z3NN123457", "device": ec.generate_private_key(ec.SECP256R1())}
        self.request("bind", **second)
        order2 = self.shop(self.token(**second), "create")["order"]
        self.assertEqual(self.confirm(order2, trade).status_code, 400)
        self.assertEqual(self.client.get("/internal/orders", headers=self.admin).get_json()["orders"][0]["id"], order2)
        self.now += TRIAL_SECONDS
        self.assertEqual(self.request("status")["state"], "paid")
        self.assertEqual(self.shop(token, "status")["state"], "invalid")

    def test_grace_to_paid_without_another_trial(self):
        self.assertEqual(self.request("status", vin=None)["state"], "unbound")
        self.assertEqual(self.client.post("/v1/device", json=self.envelope("bind_after_trial", vin=None)).status_code, 400)
        bound = self.request("bind_after_trial")
        self.assertEqual((bound["state"], bound["trialEnds"]), ("expired", self.now))
        self.assertEqual(self.request("bind")["state"], "expired")
        order = self.shop(self.token(vin=None), "create")
        self.assertTrue(self.confirm(order["order"], "10000000000000000002").get_json()["recorded"])
        self.assertEqual(self.request("status", vin=None)["state"], "paid")
        other = ec.generate_private_key(ec.SECP256R1())
        self.assertEqual(self.request("status", vin=None, device=other)["state"], "unbound")
        self.assertEqual(self.request("bind_after_trial", device=other)["state"], "conflict")

    def test_envelope_replay_stale_and_mutated(self):
        envelope = self.envelope()
        self.assertEqual(self.client.post("/v1/device", json=envelope).status_code, 200)
        self.assertEqual(self.client.post("/v1/device", json=envelope).status_code, 409)
        envelope = self.envelope(at=self.now - 301)
        self.assertEqual(self.client.post("/v1/device", json=envelope).status_code, 400)
        envelope = self.envelope()
        changed = bytearray(decode(envelope["body"]))
        changed[-1] ^= 1
        envelope["body"] = encode(changed)
        self.assertEqual(self.client.post("/v1/device", json=envelope).status_code, 400)

    def test_concurrent_binding_and_order_creation(self):
        candidates = [self.device, ec.generate_private_key(ec.SECP256R1())]
        def bind(candidate):
            with self.app.test_client() as client:
                return self.unpack(client.post("/v1/device", json=self.envelope(device=candidate)))["state"]
        with ThreadPoolExecutor(max_workers=2) as executor:
            states = list(executor.map(bind, candidates))
        self.assertCountEqual(states, ["trial", "conflict"])
        token = self.token(device=candidates[states.index("trial")])
        def order(_):
            with self.app.test_client() as client:
                return client.post("/shop/api", json={"token": token, "op": "create"}).get_json()["order"]
        with ThreadPoolExecutor(max_workers=4) as executor:
            self.assertEqual(len(set(executor.map(order, range(4)))), 1)

    def test_checkout_rejects_internal_paths_and_remote_admin(self):
        with self.client.get("/shop") as response:
            self.assertEqual(response.status_code, 200)
        with self.client.get("/shop/shop.js") as response:
            self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/shop/../store.py").status_code, 404)
        self.assertEqual(self.client.get("/internal/orders", headers=self.admin,
                                         environ_overrides={"REMOTE_ADDR": "203.0.113.5"}).status_code, 404)


if __name__ == "__main__":
    unittest.main()
