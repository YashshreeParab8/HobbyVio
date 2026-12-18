package com.hobbyvio.hobbyviobackend.controller;

import com.hobbyvio.hobbyviobackend.entity.WorkshopStore;
import com.hobbyvio.hobbyviobackend.repository.WorkshopStoreRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/workshops")
@CrossOrigin(origins = "*")
public class WorkshopStoreController {

    @Autowired
    private WorkshopStoreRepository workshopStoreRepository;

    @GetMapping
    public List<WorkshopStore> getAllWorkshops() {
        return workshopStoreRepository.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<WorkshopStore> getWorkshopById(@PathVariable Integer id) {
        return workshopStoreRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}