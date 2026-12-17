'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type Delivery, type DeliveryStatus, type Driver } from '@/lib/api';
import { useSession } from './session-provider';

const STATUS_LABEL: Record<DeliveryStatus, string> = {
  PENDING: 'Pendiente',
  ASSIGNED: 'Asignada',
  IN_TRANSIT: 'En tránsito',
  DELIVERED: 'Entregada',
  FAILED: 'Fallida',
  CANCELLED: 'Cancelada',
};

export function DeliveriesBoard() {
  const { session, logout } = useSession();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [drivers, setDrivers] = useState<Record<string, Driver[]>>({});
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const token = session?.token;
  const me = session?.me;

  const fetchDeliveries = useCallback(() => api<Delivery[]>('/deliveries', { token }), [token]);

  const refresh = useCallback(async () => {
    setDeliveries(await fetchDeliveries());
  }, [fetchDeliveries]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const list = await fetchDeliveries();
      const driversByBranch: Record<string, Driver[]> = {};
      if (me?.role === 'COORDINATOR') {
        for (const branch of me.branches) {
          driversByBranch[branch.id] = await api<Driver[]>(`/branches/${branch.id}/drivers`, {
            token,
          });
        }
      }
      if (!active) return;
      setDeliveries(list);
      setDrivers(driversByBranch);
    })().catch((err: unknown) => {
      if (active) setMessage({ kind: 'error', text: describe(err) });
    });
    return () => {
      active = false;
    };
  }, [fetchDeliveries, me, token]);

  async function run(action: () => Promise<unknown>, success: string) {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'info', text: success });
    } catch (err) {
      setMessage({ kind: 'error', text: describe(err) });
    }
    // Always reload: after a 409 the user must see the current version.
    await refresh().catch(() => undefined);
  }

  if (!session || !me) return null;

  const driverName = (delivery: Delivery) => {
    if (!delivery.activeDriverId) return '—';
    if (delivery.activeDriverId === me.id) return 'Tú';
    return (
      drivers[delivery.originBranchId]?.find((d) => d.id === delivery.activeDriverId)?.fullName ??
      'Asignado'
    );
  };

  return (
    <div className="stack">
      <header className="row between">
        <div>
          <strong>{me.fullName}</strong> · {me.role}
          {me.branches.length > 0 && ` · ${me.branches.map((b) => b.code).join(', ')}`}
        </div>
        <button type="button" className="secondary" onClick={logout}>
          Salir
        </button>
      </header>

      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind}>
          {message.text}
        </p>
      )}

      {me.role === 'COORDINATOR' && (
        <CreateDeliveryForm
          branches={me.branches}
          onCreate={(body) =>
            run(() => api('/deliveries', { token, method: 'POST', body }), 'Entrega creada')
          }
        />
      )}

      <section className="card">
        <h2>Entregas</h2>
        {deliveries.length === 0 ? (
          <p>No hay entregas visibles para ti.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Guía</th>
                <th>Destinatario</th>
                <th>Estado</th>
                <th>Compromiso</th>
                <th>Chofer</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.map((delivery) => (
                <tr key={delivery.id}>
                  <td>
                    <code>{delivery.trackingCode}</code>
                  </td>
                  <td>
                    {delivery.recipientName}
                    <br />
                    <small>{delivery.destinationAddress}</small>
                  </td>
                  <td>{STATUS_LABEL[delivery.status]}</td>
                  <td>{new Date(delivery.promisedAt).toLocaleString('es-MX')}</td>
                  <td>{driverName(delivery)}</td>
                  <td>
                    {me.role === 'COORDINATOR' &&
                      (delivery.status === 'PENDING' || delivery.status === 'ASSIGNED') && (
                        <AssignControl
                          delivery={delivery}
                          drivers={drivers[delivery.originBranchId] ?? []}
                          onAssign={(driverId) =>
                            run(
                              () =>
                                api(`/deliveries/${delivery.id}/assign`, {
                                  token,
                                  method: 'POST',
                                  body: { driverId, version: delivery.version },
                                }),
                              'Entrega asignada',
                            )
                          }
                        />
                      )}
                    {me.role === 'DRIVER' && delivery.activeDriverId === me.id && (
                      <DriverActions
                        delivery={delivery}
                        onAction={(action, label) =>
                          run(
                            () =>
                              api(`/deliveries/${delivery.id}/${action}`, {
                                token,
                                method: 'POST',
                                body: { version: delivery.version },
                              }),
                            label,
                          )
                        }
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function CreateDeliveryForm({
  branches,
  onCreate,
}: {
  branches: Array<{ id: string; code: string; name: string }>;
  onCreate: (body: {
    originBranchId: string;
    recipientName: string;
    destinationAddress: string;
    promisedAt: string;
  }) => Promise<void>;
}) {
  const [originBranchId, setOriginBranchId] = useState(branches[0]?.id ?? '');
  const [recipientName, setRecipientName] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [promisedAt, setPromisedAt] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onCreate({
      originBranchId,
      recipientName,
      destinationAddress,
      promisedAt: new Date(promisedAt).toISOString(),
    });
    setRecipientName('');
    setDestinationAddress('');
  }

  return (
    <form onSubmit={onSubmit} className="card stack" aria-labelledby="create-title">
      <h2 id="create-title">Nueva entrega</h2>
      <div className="row wrap">
        <label>
          Sucursal
          <select value={originBranchId} onChange={(e) => setOriginBranchId(e.target.value)}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Destinatario
          <input
            required
            maxLength={200}
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
          />
        </label>
        <label>
          Dirección
          <input
            required
            maxLength={500}
            value={destinationAddress}
            onChange={(e) => setDestinationAddress(e.target.value)}
          />
        </label>
        <label>
          Fecha comprometida
          <input
            type="datetime-local"
            required
            value={promisedAt}
            onChange={(e) => setPromisedAt(e.target.value)}
          />
        </label>
      </div>
      <button type="submit">Crear entrega</button>
    </form>
  );
}

function AssignControl({
  delivery,
  drivers,
  onAssign,
}: {
  delivery: Delivery;
  drivers: Driver[];
  onAssign: (driverId: string) => Promise<void>;
}) {
  const candidates = drivers.filter((d) => d.id !== delivery.activeDriverId);
  const [selected, setDriverId] = useState('');
  // Derived on every render: the previous choice may have just become the active driver.
  const driverId = candidates.some((d) => d.id === selected) ? selected : (candidates[0]?.id ?? '');
  if (candidates.length === 0) return <small>Sin choferes disponibles</small>;

  return (
    <div className="row">
      <select
        aria-label={`Chofer para ${delivery.trackingCode}`}
        value={driverId}
        onChange={(e) => setDriverId(e.target.value)}
      >
        {candidates.map((d) => (
          <option key={d.id} value={d.id}>
            {d.fullName}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => void onAssign(driverId)} disabled={!driverId}>
        {delivery.status === 'ASSIGNED' ? 'Reasignar' : 'Asignar'}
      </button>
    </div>
  );
}

function DriverActions({
  delivery,
  onAction,
}: {
  delivery: Delivery;
  onAction: (action: 'start' | 'deliver', label: string) => Promise<void>;
}) {
  if (delivery.status === 'ASSIGNED') {
    return (
      <button type="button" onClick={() => void onAction('start', 'Ruta iniciada')}>
        Iniciar ruta
      </button>
    );
  }
  if (delivery.status === 'IN_TRANSIT') {
    return (
      <button type="button" onClick={() => void onAction('deliver', 'Entrega completada')}>
        Marcar entregada
      </button>
    );
  }
  return null;
}

function describe(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return `${error.message} (la lista se actualizó)`;
  }
  return error instanceof Error ? error.message : 'Error inesperado';
}
