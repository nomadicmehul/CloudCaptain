---
title: "Ansible Playbook Examples"
description: "Real-world Ansible playbook examples for system automation, web servers, containers, and Windows management"
sidebar_label: "Playbook Examples"
sidebar_position: 4
---

# Ansible Playbook Examples

This page showcases practical, real-world Ansible playbook examples organized by use case. Each example includes the full YAML code and brief explanations to help you understand and adapt them for your infrastructure automation needs.

```mermaid
graph TB
    A["Ansible Playbook Categories"]
    A --> B["Web Server Setup"]
    A --> C["Container Management"]
    A --> D["System Administration"]
    A --> E["Variables & Tags"]
    A --> F["Network Configuration"]
    A --> G["Advanced Patterns"]
    A --> H["Windows Automation"]
    A --> I["Vault & Security"]

    B --> B1["nginx Configuration"]
    C --> C1["Docker & Compose"]
    D --> D1["Reboot, Directories, Users"]
    D --> D2["Archiving & Timestamps"]
    E --> E1["Variable Registration"]
    E --> E2["Pre/Post Tasks & Tags"]
    F --> F1["SSH Port Configuration"]
    F --> F2["Telnet Automation"]
    G --> G1["KVM Role-Based Setup"]
    G --> G2["Vagrant Integration"]
    H --> H1["Windows Ping & Users"]
    H --> H2["PowerShell Execution"]
    I --> I1["Vault Commands"]
```

---

## 1. Web Server Setup

### Nginx Configuration and Deployment

This playbook installs nginx, configures virtual hosts, manages symbolic links, and deploys static website content.

```yaml
---
- name: Deploy a static site with nginx
  hosts: webservers
  become: true
  tasks:
    - name: Ensure nginx is installed
      ansible.builtin.apt:
        name: nginx
        state: present
        update_cache: true

    - name: Start nginx service
      ansible.builtin.service:
        name: nginx
        state: started

    - name: Copy nginx site config
      ansible.builtin.copy:
        src: /home/foo/static_site.cfg
        dest: /etc/nginx/sites-available/static_site.cfg
        mode: "0644"

    - name: Create symbolic link to enable the site
      ansible.builtin.file:
        src: /etc/nginx/sites-available/static_site.cfg
        dest: /etc/nginx/sites-enabled/default
        state: link

    - name: Copy the website content
      ansible.builtin.copy:
        src: /home/foo/static-site-src/
        dest: /home/foo/static-site
        mode: "0644"
        directory_mode: "0755"

    - name: Restart nginx service
      ansible.builtin.service:
        name: nginx
        state: restarted
```

**Key Concepts:**
- Uses `become: true` for elevated privileges
- Installs packages with the `ansible.builtin.apt` module
- Handles service lifecycle with the `ansible.builtin.service` module
- Creates symbolic links for site configuration
- Copies static content to web root

---

## 2. Container Management

### Docker and Docker Compose Installation

This playbook automates Docker and Docker Compose installation on RHEL-family hosts (RHEL, Rocky Linux, AlmaLinux, CentOS Stream or Fedora, all supported by the `get.docker.com` script), with checks to skip reinstallation if already present.

```yaml
---
- name: Install Docker and Docker Compose on RHEL-family hosts
  hosts: "{{ host | default('all') }}"
  become: true

  tasks:
    - name: Upgrade all packages
      ansible.builtin.dnf:
        name: "*"
        state: latest
        update_only: true

    - name: Check if Docker is installed
      ansible.builtin.command: systemctl status docker
      register: docker_check
      changed_when: false
      ignore_errors: true

    - name: Download the Docker installer
      ansible.builtin.get_url:
        url: https://get.docker.com/
        dest: /root/install_docker.sh
        mode: "0700"
      when: docker_check.stderr.find('service could not be found') != -1

    - name: Install Docker
      ansible.builtin.command:
        cmd: /root/install_docker.sh
        creates: /usr/bin/docker
      when: docker_check.stderr.find('service could not be found') != -1

    - name: Remove the Docker installer file
      ansible.builtin.file:
        state: absent
        path: /root/install_docker.sh

    - name: Enable the Docker daemon in systemd
      ansible.builtin.systemd_service:
        name: docker
        enabled: true
        masked: false

    - name: Start the Docker daemon
      ansible.builtin.systemd_service:
        name: docker
        state: started
        masked: false

    - name: Install Docker Compose plugin (from Docker's repository)
      ansible.builtin.package:
        name: docker-compose-plugin
        state: present

    - name: Check Docker Compose version
      ansible.builtin.command: docker compose version
      register: docker_compose_check
      changed_when: false

    - name: Clone repo
      ansible.builtin.git:
        repo: https://github.com/syedsaadahmed/DevOps-Homework.git
        dest: /root/DevOps-Homework
        version: master
```

**Key Concepts:**
- Uses `register` to capture command output for conditional logic
- Leverages `ignore_errors: true` to handle expected failures
- Downloads and executes installation scripts
- Manages systemd services with proper enablement
- Clones git repositories for application deployment

---

## 3. System Administration

### Server Reboot with Wait

Demonstrates asynchronous task execution, server reboot, and waiting for the server to come back online.

```yaml
---
- name: Reboot a server and wait for it
  hosts: all
  become: true
  tasks:
    - name: Restart server
      ansible.builtin.shell: sleep 2 && shutdown -r now "Ansible updates triggered"
      async: 1
      poll: 0
      register: reboot_job
      changed_when: true
      ignore_errors: true

    - name: Wait for the server to come back
      ansible.builtin.wait_for:
        host: "{{ ansible_host | default(inventory_hostname) }}"
        port: 22
        state: started
        delay: 30
        timeout: 300
      delegate_to: localhost
      become: false
```

**Key Concepts:**
- `async: 1` runs the command asynchronously
- `poll: 0` means fire-and-forget (don't wait for result)
- `delegate_to: localhost` executes the task on the control node (where Ansible runs)
- `ansible.builtin.wait_for` pauses execution until the server responds
- On current Ansible, `ansible.builtin.reboot` does the reboot and the wait in a single task

### Create Multiple Directories

Uses the `with_items` loop to create multiple directories in a single task.

```yaml
---
- name: Create directories
  hosts: all
  become: true
  tasks:
    - name: Create multiple directories
      ansible.builtin.file:
        path: "{{ item }}"
        state: directory
        mode: "0755"
      with_items:
        - /home/ansible/dir1
        - /home/ansible/dir2
        - /home/ansible/dir3
```

**Key Concepts:**
- `with_items` iterates over a list
- Single task definition applies to all items
- More efficient than multiple similar tasks

### User Management: Create and Delete

Creates a user, then demonstrates user removal in subsequent tasks.

```yaml
---
- name: Create and delete a user
  hosts: all
  become: true
  tasks:
    - name: Create the user
      ansible.builtin.user:
        name: testuser
        password: "{{ 'testuser123' | password_hash('sha512') }}"
        groups: ansible
        shell: /bin/bash

    - name: Remove the user
      ansible.builtin.user:
        name: testuser
        state: absent
        remove: true
        force: true
```

**Key Concepts:**
- `ansible.builtin.user` handles account creation and deletion
- `password` expects a hash, so pass plain text through the `password_hash` filter
- `state: absent` removes the user
- `remove: true` deletes the home directory
- `force: true` forces removal even if user is logged in

### Date and Timestamp Operations

Captures system date/time facts and creates timestamped files.

```yaml
---
- name: Work with date and time facts
  hosts: all
  become: true
  tasks:
    - name: Display the date
      ansible.builtin.debug:
        var: ansible_date_time.date

    - name: Display the time
      ansible.builtin.debug:
        var: ansible_date_time.time

    - name: Create a file with a timestamp in its name
      ansible.builtin.file:
        path: "/home/ansible/helloworld{{ ansible_date_time.date }}.log"
        state: touch
        mode: "0644"
```

**Key Concepts:**
- `ansible_date_time` is a built-in fact
- Access specific components like `.date` and `.time`
- Use Jinja2 templating to embed variables in module arguments

### File Archiving

Creates ZIP archives of single files, multiple files, and entire directories.

```yaml
---
- name: Create zip archives
  hosts: all
  become: true
  tasks:
    - name: Zip a single file
      community.general.archive:
        path: /home/ansible/helloworld.txt
        dest: /home/ansible/helloworld.zip
        format: zip
        mode: "0644"

    - name: Zip multiple files
      community.general.archive:
        path:
          - /home/ansible/helloworld1.txt
          - /home/ansible/helloworld.txt
        dest: /home/ansible/helloworld-files.zip
        format: zip
        mode: "0644"

    - name: Zip a directory
      community.general.archive:
        path:
          - /home/ansible
        dest: /tmp/ansible-home.zip
        format: zip
        mode: "0644"
```

**Key Concepts:**
- `community.general.archive` (from the `community.general` collection) supports various formats (zip, tar, gz, bz2, xz)
- Can archive single files or lists of files
- `dest` specifies the output archive path

---

## 4. Variables and Tags

### Variable Registration and Declaration

Demonstrates variable declaration, arrays, and capturing command output with `register`.

```yaml
---
# Basic variable declaration
- name: Basic variable example
  hosts: all
  vars:
    greeting: helloworld
  tasks:
    - name: Print a variable
      ansible.builtin.debug:
        msg: "{{ greeting }}"

# Array variable example
- name: Array variable example
  hosts: all
  vars:
    worlds:
      - helloworld
      - pythonworld
  tasks:
    - name: Print the second list item
      ansible.builtin.debug:
        msg: "{{ worlds[1] }}"

# Register variable to capture command output
- name: Register variable example
  hosts: all
  tasks:
    - name: List .txt files
      ansible.builtin.find:
        paths: /home/ansible
        patterns: "*.txt"
      register: reg_output

    - name: Show the registered result
      ansible.builtin.debug:
        var: reg_output
```

**Key Concepts:**
- `vars` block defines playbook variables
- Variables are accessed with `{{ variable_name }}`
- Arrays are indexed starting from 0
- `register` captures task output for later use
- Registered variables can be used in subsequent tasks

### Pre/Post Tasks and Tags

Executes setup tasks before and cleanup tasks after main tasks; demonstrates selective execution with tags.

```yaml
---
# Pre-tasks and post-tasks with tags
- name: Post, pre tasks and tags
  hosts: all
  become: true
  tags:
    - helloworld
  pre_tasks:
    - name: Run before the main tasks
      ansible.builtin.debug:
        msg: "task with tag - helloworld"
  tasks:
    - name: Execute the main task
      ansible.builtin.debug:
        msg: "now in our node"
  post_tasks:
    - name: Run after the main tasks
      ansible.builtin.debug:
        msg: "task with tag - helloworld"

# Separate play without tags
- name: Go without tags
  hosts: localhost
  tasks:
    - name: Write the file list to a file
      ansible.builtin.shell: ls -lrt > helloworld.txt
      changed_when: true
```

**Usage Examples:**

```bash
# List all available tags
ansible-playbook preposttagseg.yml --list-tags

# Run only tasks with specific tag
ansible-playbook preposttagseg.yml --tags helloworld

# Skip tasks with specific tag
ansible-playbook preposttagseg.yml --skip-tags helloworld
```

**Key Concepts:**
- `pre_tasks` run before `tasks`
- `post_tasks` run after all tasks
- `tags` allow selective task execution
- Tags can be applied at play or task level

---

## 5. Network Configuration

### SSH Port Configuration

Modifies SSH configuration, restarts the service on a new port, and updates Ansible's connection port.

```yaml
---
- name: Setup alternate SSH port
  ansible.builtin.lineinfile:
    path: /etc/ssh/sshd_config
    regexp: "^Port"
    line: "Port 10786"
  become: true

- name: Restart server
  ansible.builtin.shell: sleep 2 && shutdown -r now "Ansible updates triggered"
  async: 1
  poll: 0
  become: true
  register: reboot_job
  changed_when: true
  ignore_errors: true

- name: Wait for the server to come back
  ansible.builtin.wait_for:
    host: "{{ KvmIP }}"
    port: 10786
    state: started
    delay: 30
    timeout: 300
  delegate_to: localhost
  become: false

- name: Changed SSH Port
  ansible.builtin.set_fact:
    ansible_port: 10786
```

**Key Concepts:**
- `ansible.builtin.lineinfile` modifies configuration files line-by-line
- `regexp` matches the line to replace
- `ansible.builtin.set_fact` updates Ansible variables for subsequent connections
- Critical to update `ansible_port` after changing SSH configuration

### Telnet Automation with Expect

Demonstrates interactive telnet login and command execution using the `ansible.builtin.expect` module.

```yaml
---
- name: Telnet {{ hostname }}
  ansible.builtin.expect:
    timeout: 10
    command: telnet 127.0.0.1 10896
    responses:
      "Escape character is": "\n"
      "login:": "root"
      "password: ": "admin123"
      "# ":
        - conf
        - hostname {{ hostname }}
        - exit
        - save all
  register: telnet_result
  ignore_errors: true
```

**Key Concepts:**
- `ansible.builtin.expect` automates interactive commands (it needs the `pexpect` Python library on the managed node)
- `responses` maps prompts to expected input
- Useful for legacy systems without API access
- Multiple commands can be chained in sequence

---

## 6. Advanced Patterns

### KVM Setup with Roles

A role-based infrastructure setup that installs KVM, configures networking, and provisions virtual machines.

**Main Playbook (infra-setup.yml):**

```yaml
---

- name: Set up KVM infrastructure
  hosts: "{{ host | default('all') }}"
  roles:
    - role: initial_server_setup
    - role: vm_setup
```

**Initial Server Setup Role (initial_server_setup/tasks/main.yml):**

```yaml
- name: Install the required software and dependencies
  become: true
  ansible.builtin.dnf:
    name:
      - libguestfs-tools
      - libvirt
      - qemu-kvm
      - virt-manager
      - virt-install
      - xorg-x11-apps
      - xauth
      - virt-viewer
      - libguestfs-xfs
    state: present
  notify: enable_service

- name: Start and enable libvirtd service
  ansible.builtin.systemd_service:
    state: started
    daemon_reload: true
    enabled: true
    name: libvirtd

- name: Destroy default virtual network
  community.libvirt.virt_net:
    command: destroy
    name: default

- name: Undefine default virtual network
  community.libvirt.virt_net:
    command: undefine
    name: default

- name: Restart libvirtd service
  ansible.builtin.systemd_service:
    state: restarted
    daemon_reload: true
    name: libvirtd

- name: Disable unwanted services on server
  ansible.builtin.service:
    name: "{{ item }}"
    enabled: false
    state: stopped
  loop:
    - firewalld
    - NetworkManager
    - ntpd
    - postfix
    - chronyd
    - avahi-daemon
    - dhclient

- name: Disable SELinux on server
  ansible.posix.selinux:
    state: disabled

- name: Setup alternate SSH port
  ansible.builtin.lineinfile:
    path: /etc/ssh/sshd_config
    regexp: "^Port"
    line: "Port 10896"

- name: Restart server
  ansible.builtin.shell: sleep 2 && shutdown -r now "Ansible updates triggered"
  async: 1
  poll: 0
  become: true
  register: initial_server_setup_reboot_job
  changed_when: true
  ignore_errors: true

- name: Wait for the server to come back
  ansible.builtin.wait_for:
    host: "{{ baseServerIP }}"
    port: 10896
    state: started
    delay: 30
    timeout: 300
  delegate_to: localhost
  become: false

- name: Changed SSH Port
  ansible.builtin.set_fact:
    ansible_port: 10896

- name: Initialize performance parameters
  ansible.builtin.raw: sysctl -p
  changed_when: true
```

**VM Setup Role (vm_setup/tasks/main.yml):**

```yaml
- name: Get server template
  ansible.builtin.command:
    cmd: mv /root/DevOps-Homework/VM_IMAGE/centos7-minimal.qcow2 /home/kvm/images/
    creates: /home/kvm/images/centos7-minimal.qcow2

- name: Run system preparation on the template
  ansible.builtin.command: virt-sysprep -a /home/kvm/images/centos7-minimal.qcow2
  changed_when: true

- name: Provision server
  ansible.builtin.command: >-
    virt-install -n {{ KVMHostname }}
    --ram 2048
    --vcpus 2
    --os-type linux
    --os-variant rhel7
    --import
    --disk path=/home/kvm/images/centos7-minimal.qcow2,device=disk,bus=virtio,format=qcow2
    --network bridge=br0
    --graphics none
    --serial tcp,host=127.0.0.1:7001,mode=bind,protocol=telnet
  changed_when: true

- name: Wait for the server to start {{ KVMHostname }}
  ansible.builtin.pause:
    seconds: 40

- name: Configure {{ KVMHostname }}
  ansible.builtin.expect:
    command: telnet 127.0.0.1 7001
    timeout: 30
    responses:
      "Escape character is": "root"
      "Password: ": "abc123+"
      "# ":
        - cd /root/DevOps-Homework/
        - docker compose up -d --build
  register: vm_setup_configure_result
  ignore_errors: true
```

**Key Concepts:**
- Roles organize tasks into reusable components
- `community.libvirt.virt_net` manages libvirt networks; the `virt-install` CLI creates the VM
- `ansible.posix.selinux` comes from the `ansible.posix` collection
- `ansible.builtin.pause` adds delays for system initialization
- `ansible.builtin.expect` automates interactive guest configuration

### Vagrant Integration with Ansible

**Vagrantfile:**

```ruby
Vagrant.configure("2") do |config|
  config.vm.box = "ubuntu/trusty64"   # Specifies the base Ubuntu Vagrant image
  config.vm.hostname = "web"          # Sets the target name for the Ansible playbook

  # Port forwarding configuration
  config.vm.network "forwarded_port", guest: 80, host: 8080     # Forwards port 80 from the VM to port 8080 on your local machine

  # Ansible provisioning
  config.vm.provision "ansible_local" do |a|
    a.playbook = "apache.yaml"  # Specifies the Ansible playbook to run (replace with your playbook filename)
  end

    #Add more provisioning blocks for additional playbooks
    #  config.vm.provision "ansible_local" do |a|
    #    a.playbook = "playbook2.yaml"  # Specifies the second Ansible playbook to run
    #  end

end
```

**Ansible Playbook (apache.yaml):**

```yaml
---
- name: Install Apache
  hosts: all
  become: true
  gather_facts: false
  tasks:
    - name: Update apt cache
      ansible.builtin.apt:
        update_cache: true

    - name: Install Apache
      ansible.builtin.apt:
        name: apache2
        state: present

    - name: Start Apache service
      ansible.builtin.service:
        name: apache2
        state: started
        enabled: true # Auto-start Apache on system boot
```

**Key Concepts:**
- Vagrant automates VM provisioning with `vagrant up`
- `ansible_local` runs Ansible inside the guest VM
- Port forwarding maps guest ports to host
- Ansible playbooks can be chained for complex setups

---

## 7. Windows Automation

### Windows Ping Test

Basic connectivity test for Windows hosts using the Windows-specific `ansible.windows.win_ping` module.

```yaml
---
- name: Ping windows host
  hosts: win_host
  tasks:
    - name: Ping win_host
      ansible.windows.win_ping:
```

**Key Concepts:**
- `ansible.windows.win_ping` is the Windows equivalent of `ansible.builtin.ping`
- Windows modules live in the `ansible.windows` collection
- Requires WinRM configured on Windows hosts
- No arguments needed for basic connectivity check

### Windows User Creation

Creates a local user on Windows systems with specified password and state.

```yaml
---
- name: Add a user
  hosts: win_host
  tasks:
    - name: Add User
      ansible.windows.win_user:
        name: testuser
        password: "test123"
        state: present
```

**Key Concepts:**
- `ansible.windows.win_user` manages Windows local accounts
- `state: present` creates the user
- `state: absent` removes the user
- Passwords must meet Windows complexity requirements

### Windows IP Configuration

Executes `ipconfig` command and displays network configuration.

```yaml
---
- name: Show Windows IP configuration
  hosts: win_hosts
  tasks:
    - name: Run ipconfig
      ansible.builtin.raw: ipconfig
      register: ipconfig
      changed_when: false

    - name: Show ipconfig output
      ansible.builtin.debug:
        var: ipconfig
```

**Key Concepts:**
- `ansible.builtin.raw` executes arbitrary commands without parsing
- Windows-specific commands work with `ansible.builtin.raw`
- Output is captured and displayed with `ansible.builtin.debug`

---

## 8. Ansible Vault (Secrets Management)

Vault encrypts sensitive files like passwords, API keys, and inventory files containing credentials.

### Create Encrypted Files

```bash
# Create a new encrypted file
ansible-vault create secrets.yml

# Encrypt an existing YAML file
ansible-vault encrypt inventory.yml
```

### View and Edit Encrypted Files

```bash
# View encrypted file (prompts for password)
ansible-vault view secrets.yml

# Edit encrypted file
ansible-vault edit secrets.yml

# Change vault password
ansible-vault rekey secrets.yml
```

### Execute Playbooks with Vault

```bash
# Prompt for vault password at runtime
ansible-playbook playbook.yml --ask-vault-pass

# Use password from file (file contains only the password)
ansible-playbook playbook.yml --vault-password-file ./vault-pass.txt

# Use password from script (script outputs password to stdout)
ansible-playbook playbook.yml --vault-password-file ./vault-pass.py
```

### Decrypting Files

```bash
# Decrypt vault file permanently
ansible-vault decrypt secrets.yml
```

**Best Practices:**
- Store vault passwords in secure password managers
- Use `.gitignore` to exclude vault password files from version control
- Rotate vault passwords regularly
- Use separate vault passwords for different environments

---

## Common Patterns and Tips

### Conditional Task Execution

```yaml
- name: Install package only if not already installed
  ansible.builtin.apt:
    name: nginx
    state: present
  when: "'nginx' not in ansible_packages"
```

### Loop Examples

```yaml
# Loop with list
- name: Create users
  ansible.builtin.user:
    name: "{{ item }}"
    state: present
  loop:
    - user1
    - user2
    - user3

# Loop with dictionary
- name: Configure services
  ansible.builtin.service:
    name: "{{ item.name }}"
    state: "{{ item.state }}"
  loop:
    - { name: 'nginx', state: 'started' }
    - { name: 'mysql', state: 'started' }
```

### Error Handling

```yaml
# Ignore errors for non-critical tasks
- name: Remove old packages
  ansible.builtin.apt:
    name: deprecated-package
    state: absent
  register: remove_result
  ignore_errors: true

# Fail on specific conditions
- name: Check disk space
  ansible.builtin.shell: set -o pipefail && df -h / | awk 'NR==2 {print $5}'
  args:
    executable: /bin/bash
  register: disk_usage
  changed_when: false
  failed_when: disk_usage.stdout | replace('%', '') | int > 90
```

### Handlers for Service Restarts

```yaml
handlers:
  - name: Restart nginx
    ansible.builtin.service:
      name: nginx
      state: restarted

tasks:
  - name: Update nginx config
    ansible.builtin.copy:
      src: nginx.conf
      dest: /etc/nginx/nginx.conf
      mode: "0644"
    notify: Restart nginx
```

---

## Running Playbooks

```bash
# Basic execution
ansible-playbook playbook.yml

# With inventory file
ansible-playbook -i inventory.ini playbook.yml

# Target specific hosts
ansible-playbook playbook.yml --limit webservers

# Run specific tags
ansible-playbook playbook.yml --tags "deploy"

# Verbose output
ansible-playbook playbook.yml -vvv

# Dry run (check mode)
ansible-playbook playbook.yml --check
```

---

## Resources

- [Official Ansible Documentation](https://docs.ansible.com/)
- [Ansible Collection Index](https://docs.ansible.com/ansible/latest/collections/index.html)
- [Ansible Galaxy - Role Library](https://galaxy.ansible.com/)
- [Ansible Best Practices](https://docs.ansible.com/ansible/latest/user_guide/playbooks_best_practices.html)
