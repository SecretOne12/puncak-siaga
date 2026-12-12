import dns from 'node:dns';
import net from 'node:net';

// Paksa resolusi IPv4 lebih dulu dan matikan auto-select IPv6
dns.setDefaultResultOrder('ipv4first');
if (typeof net.setDefaultAutoSelectFamily === 'function') {
    net.setDefaultAutoSelectFamily(false);
}