import { Modal } from './Modal';

interface LogoutDialogProps {
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Mirrors `mmc-project-tracking-demo`'s logout confirmation flow.
 * Cancelling keeps the user signed in with all data untouched; confirming
 * wipes every demo-owned key, re-seeds initial data, and signs out.
 */
export function LogoutDialog({ onCancel, onConfirm }: LogoutDialogProps) {
  return (
    <Modal
      title="Logout and reset data?"
      onClose={onCancel}
      footer={
        <>
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={onCancel}
            data-testid="cancel-logout"
          >
            Keep data
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onConfirm}
            data-testid="confirm-logout"
          >
            Logout and reset
          </button>
        </>
      }
    >
      <p>
        Logging out will permanently delete the changes you made in this browser:
      </p>
      <ul className="small mb-3">
        <li>Saved demo records and changes</li>
        <li>Unsaved form drafts</li>
      </ul>
      <p className="mb-0">
        The initial demo data will be restored. Your added or edited records
        cannot be recovered.
      </p>
    </Modal>
  );
}
