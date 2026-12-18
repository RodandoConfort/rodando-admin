import { TestBed } from '@angular/core/testing';
import { ADMIN_SOCKET_FACTORY, AdminRealtimeService } from './admin-realtime.service';
import { ADMIN_REALTIME_EVENTS, AdminRealtimeConnectionStatus } from './admin-realtime.events';

/** Minimal transport double; tests the real service's socket bindings and cleanup. */
class FakeSocket {
  private readonly handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  readonly emit = jasmine.createSpy('emit');
  readonly connect = jasmine.createSpy('connect');
  readonly disconnect = jasmine.createSpy('disconnect');
  on(event: string, handler: (...args: unknown[]) => void): void {
    const handlers = this.handlers.get(event) ?? new Set();
    handlers.add(handler);
    this.handlers.set(event, handlers);
  }
  off(event: string, handler: (...args: unknown[]) => void): void {
    this.handlers.get(event)?.delete(handler);
  }
  removeAllListeners(): void {
    this.handlers.clear();
  }
  receive(event: string, ...args: unknown[]): void {
    this.handlers.get(event)?.forEach((handler) => handler(...args));
  }
}

describe('AdminRealtimeService transport bindings', () => {
  let service: AdminRealtimeService;
  let socket: FakeSocket;
  let factory: jasmine.Spy;
  beforeEach(() => {
    socket = new FakeSocket();
    factory = jasmine.createSpy('socket factory').and.returnValue(socket);
    TestBed.configureTestingModule({
      providers: [{ provide: ADMIN_SOCKET_FACTORY, useValue: factory }],
    });
    service = TestBed.inject(AdminRealtimeService);
  });
  afterEach(() => service.disconnect());

  it('only emits room commands after server hello and again after reconnect', () => {
    const statuses: AdminRealtimeConnectionStatus[] = [];
    service.connect('token');
    const subscription = service
      .connectionStatusChanges()
      .subscribe((status) => statuses.push(status));
    expect(factory).toHaveBeenCalledWith(
      jasmine.stringMatching(/\/admin$/),
      jasmine.objectContaining({
        auth: { token: 'token' },
        autoConnect: false,
        reconnection: true,
        transports: ['websocket'],
      }),
    );
    expect(socket.connect).toHaveBeenCalledTimes(1);
    socket.receive('connect');
    service.joinTripRoom('trip');
    expect(socket.emit).not.toHaveBeenCalled();
    socket.receive('hello');
    service.joinTripRoom('trip');
    expect(socket.emit).toHaveBeenCalledOnceWith('admin:trip:join', { tripId: 'trip' });
    socket.receive('disconnect');
    service.leaveTripRoom('trip');
    expect(socket.emit).toHaveBeenCalledTimes(1);
    socket.receive('connect_error');
    socket.receive('hello');
    service.leaveTripRoom('trip');
    expect(socket.emit).toHaveBeenCalledWith('admin:trip:leave', { tripId: 'trip' });
    expect(statuses).toEqual(['connecting', 'connected', 'disconnected', 'error', 'connected']);
    subscription.unsubscribe();
  });

  it('removes subscribed listeners and replaces old sockets when credentials change', () => {
    service.connect('old');
    const received = jasmine.createSpy('received');
    const sub = service
      .on<{ tripId: string }>(ADMIN_REALTIME_EVENTS.TRIP_UPDATED)
      .subscribe(received);
    socket.receive('trip:updated', { tripId: 'one' });
    sub.unsubscribe();
    socket.receive('trip:updated', { tripId: 'two' });
    expect(received).toHaveBeenCalledOnceWith({ tripId: 'one' });
    const previous = socket;
    socket = new FakeSocket();
    factory.and.returnValue(socket);
    service.connect('new');
    expect(previous.disconnect).toHaveBeenCalledTimes(1);
    const statuses: AdminRealtimeConnectionStatus[] = [];
    const statusSub = service
      .connectionStatusChanges()
      .subscribe((status) => statuses.push(status));
    previous.receive('hello');
    service.joinTripRoom('trip');
    expect(socket.emit).not.toHaveBeenCalled();
    socket.receive('hello');
    expect(statuses).toEqual(['connecting', 'connected']);
    statusSub.unsubscribe();
    socket.receive('disconnect');
    expect(statuses).toEqual(['connecting', 'connected']);
  });
});
