output "aks_resource_group" {
  value = module.aks_network.resource_group_name
}

output "aks_subnet_id" {
  value = module.aks_network.subnet_id
}

output "jenkins_resource_group" {
  value = module.jenkins_network.resource_group_name
}

output "jenkins_subnet_id" {
  value = module.jenkins_network.subnet_id
}

output "jenkins_nsg_id" {
  value = module.jenkins_network.nsg_id
}
