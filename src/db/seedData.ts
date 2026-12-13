import {
  generateId,
  getAllLectures,
  getAllSubjects,
  saveLecture,
  saveSubject,
} from './database';
import type { Lecture, Subject } from '../types/lecture';
import { estimateLectureDuration1x } from '../utils/textParser';

const SEEDED_FLAG_KEY = 'lecture_reader_seeded_v1';

export async function seedInitialDataIfEmpty(): Promise<{
  subjects: Subject[];
  lectures: Lecture[];
}> {
  const existingSubjects = await getAllSubjects();
  const existingLectures = await getAllLectures();

  if (
    existingSubjects.length > 0 ||
    existingLectures.length > 0 ||
    localStorage.getItem(SEEDED_FLAG_KEY) === 'true'
  ) {
    return { subjects: existingSubjects, lectures: existingLectures };
  }

  const now = Date.now();
  const netSubjectId = generateId('subj');
  const sysSubjectId = generateId('subj');

  const subjects: Subject[] = [
    {
      id: netSubjectId,
      name: 'Network Technology',
      color: 'indigo',
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
    },
    {
      id: sysSubjectId,
      name: 'Systems Administration',
      color: 'emerald',
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
    },
  ];

  const rawLectures: Array<{
    subjectId: string;
    lectureNumber: string;
    title: string;
    description: string;
    content: string;
    lastOpenedAt: number | null;
    lastPlayedAt: number | null;
    progressFraction: number;
    createdOffset: number;
  }> = [
    {
      subjectId: netSubjectId,
      lectureNumber: 'Lecture 01',
      title: 'Introduction to Networking',
      description: 'Core networking concepts, topologies, LAN vs WAN, and the OSI reference model.',
      lastOpenedAt: now - 3600000 * 2,
      lastPlayedAt: now - 3600000 * 2,
      progressFraction: 0.25,
      createdOffset: 86400000 * 3,
      content: `# Introduction to Networking

Computer networking is the practice of connecting computing devices together so they can exchange data and share resources. Whether you are browsing a website, streaming a lecture, or backing up files to a campus server, underlying network protocols coordinate every packet that leaves your machine.

## Network Topologies and Types

Networks are often categorized by their geographic scale and physical or logical layout. A Local Area Network, or LAN, connects devices within a single building or campus, typically using Ethernet switches and Wi-Fi access points. In contrast, a Wide Area Network, or WAN, spans cities, countries, or continents by interconnecting multiple local networks over leased lines or fiber backbones.

Common topologies include star, mesh, and bus designs. Modern Ethernet networks almost universally rely on a star topology at the access layer, where every endpoint connects to a central switch. This isolates cable faults to a single device rather than bringing down the entire segment.

## The OSI Reference Model

To manage complexity, network engineers divide communication into seven conceptual layers known as the OSI model. Starting from the bottom, the Physical layer transmits raw bits over copper, fiber, or radio waves. The Data Link layer frames those bits and uses MAC addresses to deliver them across a local segment.

Above that, the Network layer handles logical addressing and routing between different networks using IP addresses. The Transport layer provides end-to-end communication, offering either reliable delivery with TCP or low-latency datagrams with UDP. Finally, the Session, Presentation, and Application layers handle dialog control, data encoding, and user-facing protocols like HTTP and DNS.`,
    },
    {
      subjectId: netSubjectId,
      lectureNumber: 'Lecture 02',
      title: 'Network Protocols',
      description: 'How IPv4, IPv6, ARP, DHCP, and DNS work together on modern networks.',
      lastOpenedAt: now - 86400000,
      lastPlayedAt: null,
      progressFraction: 0,
      createdOffset: 86400000 * 2.5,
      content: `# Network Protocols

Protocols are formal sets of rules that define how data is formatted, transmitted, and acknowledged across a network. Without shared protocols, devices from different manufacturers could not understand one another.

## Address Resolution and Dynamic Configuration

When a laptop joins a Wi-Fi network, it usually does not have an IP address yet. It broadcasts a DHCP Discover message to locate a local DHCP server, which leases an IPv4 address, subnet mask, default gateway, and DNS server address to the client.

Once the device has an IP address, it still needs the hardware MAC address of its default gateway to send frames on the local link. The Address Resolution Protocol, or ARP, solves this by broadcasting a question asking which device owns a given IP address, and the gateway replies with its MAC address.

## Domain Name System (DNS)

Humans remember domain names far better than numeric IP addresses. DNS acts as a distributed directory that translates human-readable names like university.edu into routable IPv4 or IPv6 addresses. Recursive resolvers query root, top-level domain, and authoritative name servers, caching results according to each record's Time to Live value.`,
    },
    {
      subjectId: netSubjectId,
      lectureNumber: 'Lecture 03',
      title: 'Transport Layer',
      description: 'Deep dive into TCP three-way handshake, flow control, congestion control, and UDP.',
      lastOpenedAt: null,
      lastPlayedAt: null,
      progressFraction: 0,
      createdOffset: 86400000 * 2,
      content: `# Transport Layer

The Transport layer bridges the gap between the best-effort packet delivery of the Network layer and the reliability requirements of user applications.

## TCP vs. UDP

Transmission Control Protocol, or TCP, is connection-oriented and guarantees that bytes arrive in order and without duplication. Before sending application data, TCP establishes a connection using a three-way handshake: SYN, SYN-ACK, and ACK. During transfer, receivers advertise a sliding window to prevent fast senders from overwhelming slower receivers.

User Datagram Protocol, or UDP, takes the opposite approach. It adds only port numbers and an optional checksum to IP packets, eliminating handshake overhead and retransmission delays. Real-time voice calls, video conferencing, and DNS queries prefer UDP because late packets are often worse than lost packets.`,
    },
    {
      subjectId: sysSubjectId,
      lectureNumber: 'Lecture 01',
      title: 'Introduction to Linux',
      description: 'Linux kernel architecture, filesystem hierarchy, permissions, and shell essentials.',
      lastOpenedAt: now - 7200000,
      lastPlayedAt: now - 7200000,
      progressFraction: 0.15,
      createdOffset: 86400000 * 2,
      content: `# Introduction to Linux

Linux powers the majority of cloud servers, containers, and supercomputers worldwide. Understanding its architecture and command-line tools is essential for every systems administrator.

## The Kernel and User Space

At the core of the operating system sits the Linux kernel, which manages CPU scheduling, memory allocation, device drivers, and filesystem access. Everything else—shells, web servers, and user applications—runs in user space and communicates with the kernel through system calls.

## Filesystem Hierarchy and Permissions

Linux organizes everything into a single unified directory tree rooted at slash. Important directories include /etc for system configuration, /var for variable logs and databases, /home for user files, and /bin or /usr/bin for executable programs.

Every file and directory has an owner, a group, and three sets of permissions: read, write, and execute. Using chmod and chown, administrators enforce least-privilege access so that a compromised service cannot modify critical system binaries.`,
    },
    {
      subjectId: sysSubjectId,
      lectureNumber: 'Lecture 02',
      title: 'Virtualization',
      description: 'Type 1 and Type 2 hypervisors, KVM, virtual networking, and snapshots.',
      lastOpenedAt: null,
      lastPlayedAt: null,
      progressFraction: 0,
      createdOffset: 86400000 * 1.5,
      content: `# Virtualization

Virtualization allows a single physical server to run multiple isolated operating systems simultaneously, dramatically improving hardware utilization and disaster recovery.

## Hypervisor Architectures

A Type 1, or bare-metal, hypervisor runs directly on the physical hardware without an underlying host operating system. Examples include VMware ESXi, Proxmox VE with KVM, and Microsoft Hyper-V. Type 2 hypervisors, such as VirtualBox, run as applications inside an existing desktop OS and are ideal for local lab testing.

## Snapshots and Live Migration

Because a virtual machine's state is encapsulated in files, administrators can capture point-in-time snapshots before applying risky kernel updates. In clustered environments with shared storage, live migration moves a running virtual machine from one physical host to another with virtually zero downtime.`,
    },
    {
      subjectId: sysSubjectId,
      lectureNumber: 'Lecture 03',
      title: 'Server Administration',
      description: 'Systemd services, log monitoring, backups, and security hardening.',
      lastOpenedAt: null,
      lastPlayedAt: null,
      progressFraction: 0,
      createdOffset: 86400000,
      content: `# Server Administration

Reliable server administration combines proactive monitoring, automated backups, and disciplined change management.

## Service Management with systemd

Most modern Linux distributions use systemd as their init system. Administrators inspect service health with systemctl status, enable services at boot with systemctl enable, and read structured logs using journalctl.

## Backups and Security Hardening

A solid backup strategy follows the 3-2-1 rule: keep three copies of data, on two different media types, with one copy stored off-site. Alongside backups, hardening SSH by disabling password authentication in favor of key-based logins and configuring a host firewall significantly reduces the server's attack surface.`,
    },
  ];

  const lectures: Lecture[] = rawLectures.map((item) => {
    const duration = estimateLectureDuration1x(item.content);
    const posSec = Math.round(duration * item.progressFraction);
    const posChar = Math.round(item.content.length * item.progressFraction);
    return {
      id: generateId('lec'),
      subjectId: item.subjectId,
      title: item.title,
      lectureNumber: item.lectureNumber,
      description: item.description,
      content: item.content,
      lastPositionChar: posChar,
      lastPositionSeconds: posSec,
      estimatedDurationSeconds: duration,
      lastOpenedAt: item.lastOpenedAt,
      lastPlayedAt: item.lastPlayedAt,
      createdAt: now - item.createdOffset,
      updatedAt: now - item.createdOffset,
    };
  });

  for (const s of subjects) {
    await saveSubject(s);
  }
  for (const l of lectures) {
    await saveLecture(l);
  }
  localStorage.setItem(SEEDED_FLAG_KEY, 'true');

  return { subjects, lectures };
}
