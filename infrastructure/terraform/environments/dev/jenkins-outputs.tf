output "jenkins_vm_id" {
  value = module.jenkins.id
}

output "jenkins_vm_name" {
  value = module.jenkins.name
}

output "jenkins_public_ip" {
  value = module.jenkins.public_ip
}

output "jenkins_private_ip" {
  value = module.jenkins.private_ip
}

output "jenkins_admin_username" {
  value = module.jenkins.admin_username
}
