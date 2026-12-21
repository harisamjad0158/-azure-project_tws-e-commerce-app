module "jenkins" {
  source = "../../modules/jenkins"

  name                = "vm-easyshop-jenkins"
  location            = var.jenkins_location
  resource_group_name = module.jenkins_network.resource_group_name
  subnet_id           = module.jenkins_network.subnet_id
  identity_id         = module.jenkins_identity.id
  ssh_public_key      = var.jenkins_ssh_public_key
  image_version       = var.jenkins_image_version

  tags = local.common_tags
}
