import { useEffect, useRef, useState } from 'react';
import WebLoginModal, { type WebLoginModalType } from './WebLoginModal';
import AccountLoginModal, { type LoginProvider } from './AccountLoginModal';

export default () => {
  const modalRef = useRef<WebLoginModalType>(null);
  const [visible, setVisible] = useState(false);
  const [account, setAccount] = useState<LoginProvider | null>(null);

  useEffect(() => {
    const handleShow = () => {
      if (visible) {
        modalRef.current?.show();
      } else {
        setVisible(true);
        requestAnimationFrame(() => {
          modalRef.current?.show();
        });
      }
    };

    const handleQrShow = () => { setAccount('wy'); };
    const handleAccount = (provider: LoginProvider = 'wy') => { setAccount(provider); };

    global.app_event.on('showWebLogin', handleShow);
    global.app_event.on('showWyQrLogin', handleQrShow);
    global.app_event.on('showAccountLogin', handleAccount);
    return () => {
      global.app_event.off('showWebLogin', handleShow);
      global.app_event.off('showWyQrLogin', handleQrShow);
      global.app_event.off('showAccountLogin', handleAccount);
    };
  }, [visible]);

  return (
    <>
      {visible ? <WebLoginModal ref={modalRef} /> : null}
      {account && <AccountLoginModal key={account} initial={account} onClose={() => { setAccount(null); }} />}
    </>
  );
};
