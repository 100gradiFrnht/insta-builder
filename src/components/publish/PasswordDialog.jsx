import { useState } from 'react';
import { checkPassword, rememberPassword } from '../../utils/bufferClient';
import { Button, TextField } from '../ui/controls';
import { Dialog } from '../ui/Dialog';

// Asks for the posting password once; the browser remembers it afterwards
export function PasswordDialog({ title, children, confirm, onDone, onClose }) {
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            await checkPassword(password);
            rememberPassword(password);
            onDone(password);
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <Dialog
            title={title}
            onClose={onClose}
            footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="password" disabled={busy || !password}>{confirm}</Button></>}
        >
            <form id="password" onSubmit={submit} className="space-y-4">
                <p className="text-gray-200">{children}</p>
                <TextField label="Posting password" type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={setPassword} autoFocus />
                {error && <p role="alert" className="text-red-300">{error}</p>}
            </form>
        </Dialog>
    );
}
